import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '../../..')
const headers = readFileSync(join(root, 'apps/api/_headers'), 'utf8')
const policy = new Map(
  /Content-Security-Policy: (.+)/.exec(headers)![1].split('; ').map((rule) => {
    const [name, ...sources] = rule.split(' ')
    return [name, sources]
  }),
)
const hostsOf = (text: string) =>
  new Set(text.match(/(?:[\w*-]+\.)+(?:googleapis|gstatic|google|googleusercontent)\.com/g) ?? [])

// Addresses that open as pages of their own.
const pages = ['ai.google.dev', 'aistudio.google.com', 'console.cloud.google.com']

const sources = ['apps/web/src', 'packages/core/src', 'packages/storage/src'].flatMap((folder) =>
  readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !path.includes('__tests__'))
    .map((path) => readFileSync(join(root, folder, path), 'utf8')),
)

it('allows exactly the hosts that the code uses', () => {
  const used = hostsOf([...sources, readFileSync(join(root, 'apps/web/index.html'), 'utf8')].join('\n'))
  for (const page of pages) used.delete(page)
  // Built from the location of a model, and from the pictures of Google accounts.
  used.add('us-central1-aiplatform.googleapis.com').add('*.googleusercontent.com')
  expect([...hostsOf([...policy.values()].flat().join(' '))].sort()).toEqual([...used].sort())
})

it('asks for no other outside address in the code', () => {
  const links = /^https?:\/\/(twitter\.com|www\.threads\.net|www\.facebook\.com|ai\.google\.dev|(api\.)?github\.com)\//
  const addresses = sources.join('\n').match(/https?:\/\/[\w.-]+\.[a-z]+\//g) ?? []
  const others = addresses.filter((address) => !links.test(address) && !/\.(google|googleapis)\.com\/$/.test(address))
  expect(others).toEqual([])
})

it('runs no inline or evaluated scripts and cannot be framed', () => {
  expect(policy.get('default-src')).toEqual(["'none'"])
  expect(policy.get('frame-ancestors')).toEqual(["'none'"])
  expect(policy.get('script-src')).toEqual(["'self'", 'https://accounts.google.com/gsi/client'])
  expect(readFileSync(join(root, 'apps/web/index.html'), 'utf8')).not.toMatch(/\son\w+=|<script(?![^>]*\ssrc=)/)
})

it('keeps the microphone for this site and leaves other hosts of the domain alone', () => {
  expect(headers).toContain('microphone=(self)')
  expect(headers).toMatch(/Strict-Transport-Security: max-age=31536000\s/)
  for (const line of headers.split('\n')) expect(line.length).toBeLessThan(2000)
})
