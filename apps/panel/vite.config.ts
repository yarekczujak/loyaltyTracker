import react from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

// in development the API is the docker compose one (Caddy on 443, its own local certificate)
const api = {target: 'https://localhost', secure: false, changeOrigin: true};

export default defineConfig({
  plugins: [react()],
  server: {proxy: {'/panel': api, '/app': api, '/health': api}},
  test: {
    environment: 'jsdom',
    // one API for all the tests (test/global-setup.ts), emptied before each test - the files one after another
    globalSetup: './test/global-setup.ts',
    setupFiles: './test/setup.ts',
    fileParallelism: false,
  },
});
