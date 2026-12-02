import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kudbee.cloudmaster', // TODO: confirm bundle ID before enrolling/signing with Apple
  appName: 'CloudMaster',
  webDir: 'dist',
  ios: {
    contentInset: 'always',
    backgroundColor: '#0b1220',
  },
  plugins: {
    SplashScreen: { launchAutoHide: true, backgroundColor: '#0b1220' },
  },
};

export default config;
