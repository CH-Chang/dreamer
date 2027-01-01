export const adLink = (href: string) => ({
  href,
  rel: 'noopener noreferrer sponsored',
  // A mail address would leave an empty tab behind.
  target: href.startsWith('mailto:') ? undefined : '_blank',
})
