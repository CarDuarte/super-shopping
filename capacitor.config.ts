import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'hn.duarte.supershopping',
  appName: 'Súper Lista',
  webDir: 'dist',
  android: { backgroundColor: '#0b7a4b' },
  plugins: {
    // Draw edge to edge and expose the status-bar / gesture-bar sizes to the stylesheet.
    // DARK = light icons, which is what the green header needs.
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
};

export default config;
