import { MAX_MESSAGE_LENGTH } from '@dreamer/core'
import { useLayoutEffect, useRef } from 'react'
import { isNative } from '../../platform/native'
import { openMicrophoneSettings, useMicrophone } from '../../platform/native/microphone'
import { Icon } from '../../shared/motifs'
import { DreamButton, IconButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { FilePreview } from './FilePreview'
import { clockLength, megabytes } from './format'
import type { ComposerState } from './use-composer'
import { canRecord, MAX_RECORDING_SECONDS, useRecorder } from './use-recorder'

export function Composer({ composer }: { composer: ComposerState }) {
  const { text, file, inputRef, canAttach, canSend, isPreparing, isSending, problem } = composer
  const pickerRef = useRef<HTMLInputElement>(null)
  const recorder = useRecorder(composer.attach)
  const isMicrophoneClosed = useMicrophone((state) => state.permission === 'denied')
  const isRecording = recorder.phase !== 'idle'
  const offersRecording = canAttach && !canSend && !isPreparing && canRecord()

  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
  }, [text, isRecording, inputRef])

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault()
        composer.submit()
      }}
    >
      {file && (
        <div className="composer-file">
          <FilePreview key={file.previewUrl} file={file} />
          <p className="message-file">
            {file.name} · {megabytes(file.blob.size)}
          </p>
          <IconButton label="移除檔案" disabled={isSending} onClick={() => composer.attach(null)}>
            <Icon name="close" />
          </IconButton>
          {file.kind === 'image' && (
            <div className="composer-once">
              <label className="option">
                <input
                  type="checkbox"
                  role="switch"
                  checked={file.once ?? false}
                  disabled={isSending}
                  onChange={({ target }) => composer.setOnce(target.checked)}
                  aria-describedby="once-hint"
                  className="tick"
                />
                只能看一次
              </label>
              <p id="once-hint" className="message-file">
                對方看過後就不能再看，但仍可能用其他方式留下照片。{!isNative && '瀏覽器擋不住螢幕截圖。'}
              </p>
            </div>
          )}
        </div>
      )}
      <ErrorText>{problem ?? recorder.error}</ErrorText>
      {recorder.error && isNative && isMicrophoneClosed && (
        <DreamButton type="button" variant="quiet" size="sm" onClick={openMicrophoneSettings}>
          開啟系統設定
        </DreamButton>
      )}
      {isRecording ? (
        <div className="composer-row">
          <IconButton label="取消錄音" onClick={recorder.cancel}>
            <Icon name="trash" />
          </IconButton>
          <p className="composer-recording">
            <span role="status">{recorder.phase === 'starting' ? '準備錄音' : '錄音中'}</span>
            <span className="tabular-nums">
              {clockLength(recorder.seconds)} / {clockLength(MAX_RECORDING_SECONDS)}
            </span>
          </p>
          <IconButton label="完成錄音" onClick={recorder.stop} autoFocus>
            <Icon name="stop" />
          </IconButton>
        </div>
      ) : (
        <div className="composer-row">
          {canAttach && (
            <>
              <input
                ref={pickerRef}
                type="file"
                accept="image/*,video/*,audio/*"
                aria-label="選擇檔案"
                hidden
                onChange={({ target }) => {
                  const files = [...(target.files ?? [])]
                  target.value = ''
                  if (files.length) void composer.addFiles(files)
                }}
              />
              <IconButton
                label="加入圖片、影片或音訊"
                aria-busy={isPreparing || undefined}
                disabled={isPreparing || isSending}
                onClick={() => pickerRef.current!.click()}
              >
                <Icon name="attach" />
              </IconButton>
            </>
          )}
          <textarea
            ref={inputRef}
            aria-label="訊息"
            placeholder="寫訊息"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            readOnly={isSending}
            onChange={({ target }) => composer.write(target.value)}
            onKeyDown={composer.onKeyDown}
            onPaste={composer.onPaste}
            className="field"
          />
          {offersRecording ? (
            <IconButton label="錄音" onClick={recorder.start}>
              <Icon name="mic" />
            </IconButton>
          ) : (
            <IconButton
              type="submit"
              label="傳送"
              aria-busy={isSending || undefined}
              disabled={!canSend || isSending}
              onMouseDown={(event) => event.preventDefault()}
              className="text-accent"
            >
              <Icon name="send" />
            </IconButton>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {isPreparing && '正在讀取檔案'}
      </p>
    </form>
  )
}
