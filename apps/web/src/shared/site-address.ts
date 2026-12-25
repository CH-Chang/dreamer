import { siteOrigin } from '../platform/native/site'

export const siteAddress = (path: string) => new URL(import.meta.env.BASE_URL + path.slice(1), siteOrigin).href
