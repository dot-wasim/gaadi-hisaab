import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gaadihisaab.app',
  appName: 'Gaadi Hisaab',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  }
};

export default config;
