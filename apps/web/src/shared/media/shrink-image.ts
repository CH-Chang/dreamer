import { NoticeError } from '../errors'

export interface ShrunkImage {
  blob: Blob
  width: number
  height: number
}

// Drawing anew also leaves behind where the picture was taken.
export async function shrinkImage(file: Blob, maxSide: number, type: string): Promise<ShrunkImage> {
  const image = await createImageBitmap(file).catch(() => {
    throw new NoticeError('無法讀取這張圖片，請換一張')
  })
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88))
  if (!blob) throw new NoticeError('無法處理這張圖片，請換一張')
  return { blob, width: canvas.width, height: canvas.height }
}
