import { NoticeError } from '../../shared/errors'

const MAX_SIZE = 400

export async function shrinkAvatar(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new NoticeError('無法讀取這張圖片，請換一張')
  })
  const scale = Math.min(1, MAX_SIZE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  // WebP keeps transparency, and browsers that cannot write it fall back to PNG.
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88))
  if (!blob) throw new NoticeError('無法處理這張圖片，請換一張')
  return blob
}
