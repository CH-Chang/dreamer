import { useEffect, useState } from 'react'

export function useInView(rootMargin: string) {
  const [element, setElement] = useState<Element | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)!.isIntersecting), { rootMargin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, rootMargin])

  return { ref: setElement, inView }
}
