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

export async function shareFile(name: string, content: string) {
  const { uri } = await Filesystem.writeFile({
    path: name,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  })
  await openSheet({ title: name, files: [uri] })
}
