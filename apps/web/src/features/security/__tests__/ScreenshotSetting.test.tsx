import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import ScreenshotSetting from '../ScreenshotSetting'

const { block } = vi.hoisted(() => ({ block: vi.fn(async () => {}) }))
vi.mock('../../../platform/native/screenshots-plugin', () => ({
  Screenshots: { read: async () => ({ blocked: false }), block },
}))

it('describes the switch and turns it on from its label', async () => {
  render(<ScreenshotSetting />)
  const control = await screen.findByRole('switch', { name: '防止螢幕截圖' })
  expect(control).toHaveAccessibleDescription(/別的裝置不受影響/)
  await userEvent.click(screen.getByText('防止螢幕截圖'))
  await waitFor(() => expect(control).toBeChecked())
  expect(block).toHaveBeenCalledWith({ blocked: true })
})
