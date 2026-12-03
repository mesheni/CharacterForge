import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'app.characterforge.android',
  appName: 'Кузница персонажей',
  webDir: 'dist',
  android: {
    backgroundColor: '#101113',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
    },
  },
}

export default config
