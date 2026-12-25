import type { ArtworkKind, Language } from './entities'

export interface TextPrompt {
  prompt: string
  system: string
}

const ARTWORK_PREFIXES: Record<ArtworkKind, Record<Language, string>> = {
  comic: {
    'zh-TW': '夢境連環漫畫插畫風格：',
    'zh-CN': '梦境连环漫画插画风格：',
    'en-US': 'Dream comic illustration style: ',
  },
  video: {
    'zh-TW': '夢境般唯美電影鏡頭場景：',
    'zh-CN': '夢境般唯美電影鏡頭場景：',
    'en-US': 'Dream-like cinematic scene: ',
  },
}

export const artworkPrompt = (kind: ArtworkKind, description: string, language: Language) =>
  ARTWORK_PREFIXES[kind][language] + description

export const titlePrompt = (description: string): TextPrompt => ({
  prompt: `請根據以下夢境內容的語言，產生 3 個與該語言相同、簡短且富有詩意或吸引人的夢境標題，每行一個標題，不要有編號或額外說明：\n${description}`,
  system: '你是一個夢境解析與命名大師。請偵測夢境描述的語言，並以完全相同的語言輸出 3 行標題。',
})

export const polishPrompt = (text: string): TextPrompt => ({
  prompt: text.trim(),
  system:
    '你是一個夢境日記的編輯助手。請潤飾以下夢境內文，保持原意、改善流暢度與可讀性，使用繁體中文。只回傳潤飾後的內文。',
})
