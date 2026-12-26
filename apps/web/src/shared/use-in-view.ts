import { useEffect, useState } from 'react'

// A margin reaches beyond a scrolling box only when that box is named as the root.
export function useInView(rootMargin: string, rootSelector?: string) {
  const [element, setElement] = useState<Element | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)!.isIntersecting), {
      rootMargin,
      root: rootSelector ? element.closest(rootSelector) : null,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, rootMargin, rootSelector])

  return { ref: setElement, inView }
}
