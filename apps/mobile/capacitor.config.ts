/// <reference types="@capacitor/app" />
/// <reference types="@capgo/capacitor-social-login" />
import type { CapacitorConfig } from '@capacitor/cli'

const ink = '#041219'

const config: CapacitorConfig = {
  appId: 'app.dreamer.journal',
  appName: '夢貘',
  webDir: '../web/dist',
  backgroundColor: ink,
  plugins: {
    App: { enableEdgeGestureHandler: true },
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
}

export default config
