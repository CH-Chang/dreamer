import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share, type ShareOptions } from '@capacitor/share'

const openSheet = (options: ShareOptions) =>
  Share.share(options).then(
    () => undefined,
    (error: Error) => {
      if (!/cancel/i.test(error.message)) throw error
    },
  )

export const shareLink = (text: string, url: string) => openSheet({ text, url })

export const shareText = (text: string) => openSheet({ text })

const dataOf = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

export const shareFile = (name: string, content: string) => shareWritten(name, content, Encoding.UTF8)

// Without an encoding the data is read as base64.
export const sharePicture = async (name: string, picture: Blob) => shareWritten(name, await dataOf(picture))

async function shareWritten(name: string, data: string, encoding?: Encoding) {
  const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding })
  await openSheet({ title: name, files: [uri] })
}
