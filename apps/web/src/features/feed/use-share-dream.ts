import type { DreamView } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { isNative } from '../../platform/native'
import { dreamAddress, shareText } from '../dreams/share'

const NOTE_MS = 2500

export function useShareDream(dream: DreamView) {
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), NOTE_MS)
    return () => clearTimeout(timer)
  }, [note])

  const share = async () => {
    const text = shareText(dream)
    const address = dreamAddress(dream.id)
    try {
      if (isNative) return await (await import('../../platform/native/share')).shareLink(text, address)
      await navigator.clipboard.writeText(`${text}\n${address}`)
      setNote('已複製')
    } catch {
      setNote('無法分享')
    }
  }

  return { share, note }
}
