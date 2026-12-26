{
  const root = document.documentElement
  let choice
  try {
    choice = localStorage.getItem('dreamer_theme')
  } catch {}
  root.dataset.theme = choice ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).backgroundColor
}
