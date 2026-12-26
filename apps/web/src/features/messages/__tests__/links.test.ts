import { afterEach, expect, it } from 'vitest'
import { siteAddress } from '../../../shared/site-address'
import { useConnection } from '../../../stores/connection'
import { splitLinks } from '../links'

afterEach(() => useConnection.setState({ serverUrl: '' }))

it('finds links between Chinese text and leaves the punctuation outside', () => {
  expect(splitLinks('看這個https://example.com/a?b=1。很美')).toEqual([
    { text: '看這個' },
    { text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1', dreamId: undefined },
    { text: '。很美' },
  ])
})

it('knows dreams of this site and of the connected server only', () => {
  useConnection.setState({ serverUrl: 'https://dreamer.example' })
  const idOf = (address: string) => splitLinks(address)[0].dreamId
  expect(idOf(siteAddress('/dream/abc-1'))).toBe('abc-1')
  expect(idOf('https://dreamer.example/dream/abc?from=1')).toBe('abc')
  expect(idOf('https://other.example/dream/abc')).toBeUndefined()
  expect(idOf('https://dreamer.example/dream/abc/more')).toBe('abc')
  expect(idOf('https://dreamer.example/settings')).toBeUndefined()
})

it('makes no link of other protocols', () => {
  expect(splitLinks('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }])
})
