import { defineConfig } from 'vite';
// Un único script clásico: así también funciona abierto como archivo local en iOS.
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 200000, chunkSizeWarningLimit: 4000, modulePreload: false, rollupOptions: { output: { format: 'iife', entryFileNames: 'app.js', assetFileNames: '[name][extname]' } } }, plugins: [{ name: 'classic', enforce: 'post', transformIndexHtml: h => h.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>').replace(/ crossorigin/g, '') }] });
