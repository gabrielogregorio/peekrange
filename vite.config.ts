import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // caminho relativo: o mesmo build roda em localhost e no GitHub Pages (usuario.github.io/repo/)
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1' },
  build: { target: 'es2022' },
});
