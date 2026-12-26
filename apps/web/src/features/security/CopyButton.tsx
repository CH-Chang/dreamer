import { useState } from 'react'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'

const results = { copied: '已複製', refused: '無法複製，請長按文字選取' }

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<keyof typeof results | null>(null)

  return (
    <>
      <DreamButton
        type="button"
        variant="ghost"
        size="sm"
        icon={<Icon name={result === 'copied' ? 'check' : 'copy'} />}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setResult('copied'),
            () => setResult('refused'),
          )
        }
      >
        {result === 'copied' ? results.copied : label}
      </DreamButton>
      <span role="status" className={result === 'refused' ? 'w-full text-small text-warn' : 'sr-only'}>
        {result && results[result]}
      </span>
    </>
  )
}
