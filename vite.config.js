import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin';
import buildConfig from './build.config';

export default defineConfig({
  appType: 'spa',
  publicDir: 'public',
  base: buildConfig.base,
  server: {
    port: 3000,
    host: true,
    fs: {
      allow: ['..'],
    },
  },
  plugins: [
    vanillaExtractPlugin(),
    react(),
  ],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
