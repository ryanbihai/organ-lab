import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // 相对路径：同时适配本地 dev 与 GitHub Pages 子路径（/<repo>/）
  server: { host: '127.0.0.1', port: 5173, strictPort: false },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
});
