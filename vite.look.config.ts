// Dev server for screenshots ("looks"). No hot reload: every look opens a fresh page, and a reload
// in the middle of one would lose the scene the shot set up.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  cacheDir: 'node_modules/.vite-look',
  server: { host: '127.0.0.1', port: 5190, strictPort: true, hmr: false, watch: null },
});
