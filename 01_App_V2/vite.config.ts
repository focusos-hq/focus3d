import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => ({
  plugins: [react()],
  build: {
    rollupOptions: { input: mode === 'release' ? { app: 'index.html' } : { app: 'index.html', driveTest: 'drive-test.html' } },
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
}));
