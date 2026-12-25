export type NonceGuard = (nonce: string, expiresAt: number) => Promise<boolean>
