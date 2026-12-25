import { expect, type BrowserContext } from '@playwright/test'

export class Guard {
  private problems: string[] = []
  // WebKit reports the font hosts, which the closed proxy port keeps away.
  private readonly allowed = [/^Failed to preconnect to https:\/\/fonts\.(googleapis|gstatic)\.com\//]

  watch(context: BrowserContext) {
    context.on('weberror', (error) => this.report(String(error.error())))
    context.on('console', (message) => {
      if (message.type() === 'error') this.report(`${message.text()} ${message.location().url}`)
    })
  }

  report(problem: string) {
    this.problems.push(problem)
  }

  allow(pattern: RegExp) {
    this.allowed.push(pattern)
  }

  take() {
    const problems = this.problems.filter((problem) => !this.allowed.some((pattern) => pattern.test(problem)))
    this.problems = []
    return problems
  }

  expectClean() {
    expect(this.take(), 'console errors and outside requests').toEqual([])
  }
}
