import { useEffect } from 'react'

const KEYBOARD_HEIGHT = 150

// The on-screen keyboard covers the page in some browsers and shrinks it in others. This follows both.
export function useVisibleHeight() {
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const { style, dataset } = document.documentElement
    let width = 0
    let tallest = 0

    const follow = () => {
      if (view.scale !== 1) return
      if (view.width !== width) tallest = 0
      width = view.width
      tallest = Math.max(tallest, view.height)
      if (tallest - view.height > KEYBOARD_HEIGHT) {
        dataset.keyboard = ''
        style.setProperty('--view-height', `${view.height}px`)
        style.setProperty('--view-top', `${view.offsetTop}px`)
      } else release()
    }
    const release = () => {
      delete dataset.keyboard
      style.removeProperty('--view-height')
      style.removeProperty('--view-top')
    }

    follow()
    view.addEventListener('resize', follow)
    view.addEventListener('scroll', follow)
    return () => {
      view.removeEventListener('resize', follow)
      view.removeEventListener('scroll', follow)
      release()
    }
  }, [])
}
