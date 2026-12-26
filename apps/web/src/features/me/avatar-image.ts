import { shrinkImage } from '../../shared/media/shrink-image'

const MAX_SIZE = 400

// WebP keeps transparency, and browsers that cannot write it fall back to PNG.
export const shrinkAvatar = async (file: File) => (await shrinkImage(file, MAX_SIZE, 'image/webp')).blob
