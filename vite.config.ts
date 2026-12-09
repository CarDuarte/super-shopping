import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Store catalogs don't allow cross-origin browser calls. The Android app uses native HTTP;
// during local development these proxies stand in for it.
const stores: Record<string, string> = {
  colonia: 'https://www.lacolonia.com',
  walmart: 'https://www.walmart.com.hn',
  paiz: 'https://www.paiz.com.hn',
  pricesmart: 'https://www.pricesmart.com',
};

export default defineConfig({
  // './' works inside the APK; the GitHub Pages build passes VITE_BASE=/super-shopping/
  base: process.env.VITE_BASE || './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || 'dev') },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: {
    proxy: Object.fromEntries(
      Object.entries(stores).map(([id, target]) => [
        `/__px/${id}`,
        { target, changeOrigin: true, rewrite: (p: string) => p.replace(`/__px/${id}`, '') },
      ]),
    ),
  },
});
