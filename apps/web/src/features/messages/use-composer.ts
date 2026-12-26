import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import { prepareGoogle } from '../../app/google-access'
import { fetchConfig } from '../../app/server-gateway'
import { isComposing } from '../../shared/ui/isComposing'
import { useAction } from '../../shared/use-action'
import { onAccountChange } from '../../stores/session'
import { sendMessage } from './outbox'
import { discardFile, prepareFile, type PreparedFile } from './prepare-file'

interface MessageDraft {
  text: string
  file: PreparedFile | null
}

const nothing: MessageDraft = { text: '', file: null }
const drafts = new Map<string, MessageDraft>()

onAccountChange(() => {
  drafts.forEach(({ file }) => discardFile(file))
  drafts.clear()
})

// On a touch keyboard Enter is the only way to a new line.
const sendsWithEnter = () => window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? true

const holdsFiles = ({ dataTransfer }: DragEvent) => dataTransfer.types.includes('Files')

export function useComposer(handle: string, canAttach: boolean, refusal = '對方接受後才能傳檔案') {
  const [draft, setDraft] = useState(drafts.get(handle) ?? nothing)
  const [note, setNote] = useState<string | null>(null)
  const [isDropping, setIsDropping] = useState(false)
  const [canSendOnce, setCanSendOnce] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const { text, file } = draft

  const change = (fields: Partial<MessageDraft>) => {
    const next = { ...nothing, ...drafts.get(handle), ...fields }
    drafts.set(handle, next)
    setDraft(next)
  }

  useEffect(() => {
    if (canAttach) prepareGoogle().catch(() => undefined)
  }, [canAttach])

  const isImage = file?.kind === 'image'
  useEffect(() => {
    if (!isImage) return
    fetchConfig().then(
      ({ viewOnce = false }) => setCanSendOnce(viewOnce),
      () => undefined,
    )
  }, [isImage])

  const attach = (next: PreparedFile | null) => {
    discardFile(drafts.get(handle)?.file ?? null)
    change({ file: next })
  }

  const setOnce = (isOnce: boolean) => file && change({ file: { ...file, once: isOnce || undefined } })

  const preparation = useAction(async (files: File[]) => {
    setNote(null)
    if (!canAttach) return setNote(refusal)
    attach(await prepareFile(files[0]))
    if (files.length > 1) setNote('一則訊息只能放一個檔案，已加入第一個')
    inputRef.current?.focus()
  })

  const sending = useAction(async () => {
    await sendMessage(handle, text.trim(), file)
    setNote(null)
    change(nothing)
  })

  const canSend = (text.trim() !== '' || file !== null) && !preparation.busy
  const submit = () => {
    if (canSend) void sending.run()
  }

  return {
    text,
    file,
    inputRef,
    canAttach,
    canSend,
    isDropping,
    isPreparing: preparation.busy,
    isSending: sending.busy,
    problem: sending.error ?? preparation.error ?? note,
    write: (value: string) => change({ text: value }),
    addFiles: preparation.run,
    attach,
    setOnce,
    offersOnce: isImage && (canSendOnce || file.once === true),
    submit,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.shiftKey || isComposing(event) || !sendsWithEnter()) return
      event.preventDefault()
      submit()
    },
    onPaste: (event: ClipboardEvent) => {
      const files = [...event.clipboardData.files]
      if (!files.length) return
      event.preventDefault()
      void preparation.run(files)
    },
    dropArea: {
      onDragOver: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        event.preventDefault()
        setIsDropping(true)
      },
      onDragLeave: ({ currentTarget, relatedTarget }: DragEvent) => {
        if (!currentTarget.contains(relatedTarget as Node | null)) setIsDropping(false)
      },
      onDrop: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        event.preventDefault()
        setIsDropping(false)
        void preparation.run([...event.dataTransfer.files])
      },
    },
  }
}

export type ComposerState = ReturnType<typeof useComposer>
