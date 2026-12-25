const EXCERPT_LENGTH = 140

const segmenter = new Intl.Segmenter('zh-Hant')

export function excerptOf(text: string) {
  const plain = text.replace(/\s+/g, ' ').trim()
  let excerpt = ''
  let count = 0
  for (const { segment } of segmenter.segment(plain)) {
    if (count++ === EXCERPT_LENGTH) return `${excerpt}…`
    excerpt += segment
  }
  return excerpt
}
