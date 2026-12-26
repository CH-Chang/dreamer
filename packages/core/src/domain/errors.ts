export type DomainErrorCode = 'invalid' | 'unauthenticated' | 'forbidden' | 'not-found' | 'conflict' | 'quota'

export class DomainError extends Error {
  override readonly name = 'DomainError'

  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly reason?: string,
  ) {
    super(message)
  }
}

export const handleTaken = () => new DomainError('conflict', '這個 ID 已有人使用', 'handle_taken')

export const needsTerms = () => new DomainError('conflict', '請先確認年齡並同意服務條款', 'needs_terms')

export const needsConsent = () => new DomainError('conflict', '請先確認年齡並同意服務條款', 'needs_consent')

export const changedMeanwhile = () => new DomainError('conflict', '剛剛有其他變動，請再試一次', 'changed')

export const identityTaken = () => new DomainError('conflict', '這個登入方式已連結其他帳號', 'identity_taken')
