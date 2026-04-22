import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'health.anya.bank',
  appName: 'Anya Bank',
  webDir: 'web/dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
