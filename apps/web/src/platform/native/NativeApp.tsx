import { App } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { useEffect, useEffectEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { useTheme } from '../../stores/theme'
import { Appearance } from './appearance-plugin'
import { goBack, previewBack } from './go-back'
import { siteOrigin } from './site'
import { UpdateDialog } from './UpdateDialog'

const isAndroid = Capacitor.getPlatform() === 'android'

export default function NativeApp() {
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)

  const { choice, theme } = useTheme()

  const back = useEffectEvent(() =>
    goBack({
      openHome: (path) => navigate(path, { replace: true }),
      askToLeave: () => setLeaving(isAndroid),
    }),
  )

  const openLink = useEffectEvent((address: string) => {
    const { origin, pathname, search, hash } = new URL(address)
    if (origin !== siteOrigin) return
    setLeaving(false)
    navigate(pathname + search + hash)
  })

  useEffect(() => {
    const listeners = [
      App.addListener('backButton', () => back()),
      App.addListener('edgeGesture', ({ phase, progress, swipeEdge }) => {
        if (!isAndroid && swipeEdge === 'right') return
        previewBack(phase === 'start' || phase === 'progress' ? (progress ?? 0) : 0)
        if (phase === 'commit') back()
      }),
      App.addListener('appUrlOpen', ({ url }) => openLink(url)),
    ]
    return () => listeners.forEach((listener) => void listener.then((handle) => handle.remove()))
  }, [])

  useEffect(() => {
    void SystemBars.setStyle({ style: theme === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Dark })
  }, [theme])

  useEffect(() => {
    if (isAndroid) void Appearance.choose({ choice })
  }, [choice])

  return (
    <>
      <Dialog open={leaving} onClose={() => setLeaving(false)} title="要離開夢貘嗎？" role="alertdialog">
        <div className="flex justify-end gap-3 pt-2 pb-6">
          <DreamButton type="button" variant="ghost" data-autofocus onClick={() => setLeaving(false)}>
            留下
          </DreamButton>
          <DreamButton type="button" onClick={() => App.exitApp()}>
            離開
          </DreamButton>
        </div>
      </Dialog>
      {isAndroid && <UpdateDialog />}
    </>
  )
}
