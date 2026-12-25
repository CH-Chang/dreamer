import { App } from '@capacitor/app'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { useAppUpdate } from './app-update-store'
import { AppUpdater } from './app-updater-plugin'

export function UpdateDialog() {
  const update = useAppUpdate((state) => state.update)
  const phase = useAppUpdate((state) => state.phase)
  const check = useAppUpdate((state) => state.check)
  const setPhase = useAppUpdate((state) => state.setPhase)
  const dismiss = useAppUpdate((state) => state.dismiss)
  const [progress, setProgress] = useState<number | null>(null)
  const mounted = useRef(true)

  const launchInstaller = useEffectEvent(async () => {
    try {
      const { allowed } = await AppUpdater.canInstall()
      if (!mounted.current) return
      if (!allowed) {
        setPhase('permission')
        await AppUpdater.openInstallSettings()
        return
      }
      setPhase('ready')
      await AppUpdater.install()
    } catch {
      if (mounted.current) setPhase('error')
    }
  })

  const resumeInstall = useEffectEvent(async (isActive: boolean) => {
    if (!isActive || phase !== 'permission') return
    try {
      const { allowed } = await AppUpdater.canInstall()
      if (!mounted.current || !allowed) return
      setPhase('ready')
      await AppUpdater.install()
    } catch {
      if (mounted.current) setPhase('error')
    }
  })

  useEffect(() => {
    mounted.current = true
    const controller = new AbortController()
    const listener = App.addListener('appStateChange', ({ isActive }) => void resumeInstall(isActive))
    void check({ signal: controller.signal })

    return () => {
      mounted.current = false
      controller.abort()
      void listener.then((handle) => handle.remove())
    }
  }, [check])

  async function startDownload() {
    if (!update || useAppUpdate.getState().phase === 'downloading') return
    setProgress(null)
    setPhase('downloading')
    const listener = AppUpdater.addListener('progress', ({ progress: next }) => {
      if (mounted.current) setProgress(next)
    })
    try {
      await AppUpdater.download({ url: update.url })
      if (!mounted.current) return
      await launchInstaller()
    } catch {
      if (mounted.current) setPhase('error')
    } finally {
      void listener.then((handle) => handle.remove())
    }
  }

  const open = update !== null && phase !== 'idle' && phase !== 'checking'

  return (
    <Dialog open={open} onClose={dismiss} title={`發現新版本 ${update?.version ?? ''}`} role="alertdialog">
      {phase === 'available' && (
        <>
          <p className="text-fore-dim">有可用的更新，是否立即下載並安裝？</p>
          <div className="flex justify-end gap-3 pt-4 pb-6">
            <DreamButton type="button" variant="ghost" onClick={dismiss}>
              稍後
            </DreamButton>
            <DreamButton type="button" data-autofocus onClick={() => void startDownload()}>
              立即更新
            </DreamButton>
          </div>
        </>
      )}

      {phase === 'downloading' && (
        <div className="space-y-3 pt-1 pb-6">
          <p className="text-fore-dim">
            {progress === null ? '正在下載更新…' : `正在下載更新… ${progress}%`}
          </p>
          <div
            role="progressbar"
            aria-label="下載更新進度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress ?? undefined}
            className="h-2 w-full overflow-hidden rounded-full bg-ground-700"
          >
            <div
              className={`h-full rounded-full bg-accent transition-[width] duration-150 ${progress === null ? 'w-1/3 animate-pulse' : ''}`}
              style={progress === null ? undefined : { width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {phase === 'permission' && (
        <>
          <p className="text-fore-dim">請允許安裝未知來源應用程式，返回後將繼續安裝。</p>
          <div className="flex justify-end gap-3 pt-4 pb-6">
            <DreamButton type="button" variant="ghost" onClick={dismiss}>
              稍後
            </DreamButton>
            <DreamButton type="button" data-autofocus onClick={() => void launchInstaller()}>
              前往設定
            </DreamButton>
          </div>
        </>
      )}

      {phase === 'ready' && (
        <>
          <p className="text-fore-dim">更新已下載完成，若安裝畫面未自動開啟請點擊下方按鈕。</p>
          <div className="flex justify-end gap-3 pt-4 pb-6">
            <DreamButton type="button" variant="ghost" onClick={dismiss}>
              關閉
            </DreamButton>
            <DreamButton type="button" data-autofocus onClick={() => void launchInstaller()}>
              立即安裝
            </DreamButton>
          </div>
        </>
      )}

      {phase === 'error' && (
        <>
          <p className="text-warn">更新失敗，請確認網路連線後再試一次。</p>
          <div className="flex justify-end gap-3 pt-4 pb-6">
            <DreamButton type="button" variant="ghost" onClick={dismiss}>
              關閉
            </DreamButton>
            <DreamButton type="button" data-autofocus onClick={() => void startDownload()}>
              重試
            </DreamButton>
          </div>
        </>
      )}
    </Dialog>
  )
}
