import { registerPlugin } from '@capacitor/core'
import type { ThemeChoice } from '../../stores/theme'

export const Appearance = registerPlugin<{ choose(options: { choice: ThemeChoice }): Promise<void> }>('Appearance')
