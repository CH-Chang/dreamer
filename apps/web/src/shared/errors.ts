import { DomainError, type DomainErrorCode, type SecondStepRequest } from '@dreamer/core'

// An error whose message is written for the person using the page.
export class NoticeError extends Error {}

export class RequestError extends NoticeError {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export class AccessRequiredError extends NoticeError {
  constructor() {
    super('需要你的 Google 授權才能繼續')
  }
}

export class SecondStepError extends DomainError {
  constructor(
    message: string,
    readonly request: SecondStepRequest,
  ) {
    super('conflict', message, 'needs_second_step')
  }
}

export const isDomainError = (error: unknown, ...codes: DomainErrorCode[]): error is DomainError =>
  error instanceof DomainError && codes.includes(error.code)

export const asksForConsent = (error: unknown): error is DomainError =>
  isDomainError(error, 'conflict') && (error.reason === 'needs_terms' || error.reason === 'needs_consent')

export const hasReason = (error: unknown, reason: string) => error instanceof DomainError && error.reason === reason

export const messageOf = (error: unknown): string =>
  error instanceof DomainError || error instanceof NoticeError ? error.message : '發生錯誤，請稍後再試'
