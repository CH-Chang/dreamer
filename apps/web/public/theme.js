{
  const root = document.documentElement
  const choice = localStorage.getItem('dreamer_theme') ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
  root.dataset.theme = location.pathname.endsWith('/feed') ? 'dark' : choice
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).backgroundColor
}
