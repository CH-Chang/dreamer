import { describe, expect, it } from 'vitest'
import { completeMention, findMentionQuery, splitMentions } from '../mentions'

const ann = { handle: 'ann', name: '小安', avatar_url: '', bio: '' }

describe('mentions', () => {
  it('opens after @ but not inside an email address', () => {
    expect(findMentionQuery('嗨 @', 3)).toEqual({ start: 2, text: '' })
    expect(findMentionQuery('嗨 @小', 4)).toEqual({ start: 2, text: '小' })
    expect(findMentionQuery('a@b', 3)).toBeNull()
  })

  it('completes the handle where the cursor is', () => {
    expect(completeMention('嗨 @小 好', { start: 2, text: '小' }, 'ann')).toEqual({ text: '嗨 @ann 好', caret: 7 })
  })

  it('links whole handles only', () => {
    expect(splitMentions('嗨 @ann 和 @annie', [ann]).filter(({ mentioned }) => mentioned)).toEqual([
      { text: '@ann', mentioned: ann },
    ])
  })
})
