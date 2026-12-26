/// <reference types="@capacitor/app" />
/// <reference types="@capgo/capacitor-social-login" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.dreamer.journal',
  appName: '夢貘',
  webDir: '../web/dist',
  backgroundColor: '#00000000',
  plugins: {
    App: { enableEdgeGestureHandler: true },
    SystemBars: { style: 'DEFAULT', initialViewportFitValueHint: 'cover' },
    SocialLogin: {
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
}

export default config
