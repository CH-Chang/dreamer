import { useState } from 'react'
import { isNative } from '../../platform/native'
import { siteAddress } from '../../shared/site-address'
import { personAddress } from '../people/use-person'

export function useSharePage(handle: string) {
  const [message, setMessage] = useState('')

  const share = async () => {
    const url = siteAddress(personAddress(handle))
    try {
      if (isNative) return await (await import('../../platform/native/share')).shareLink(`@${handle} 的夢境`, url)
      await navigator.clipboard.writeText(url)
      setMessage('已複製連結')
    } catch {
      setMessage(`無法分享，網址是 ${url}`)
    }
  }

  return { share, message }
}
