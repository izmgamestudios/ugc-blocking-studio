// vite.config.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Self-hosts the MediaPipe Tasks Vision WASM (Apache-2.0, ~15 MB) instead of committing it or
 * loading it from a CDN: served from node_modules in dev, emitted to dist/mediapipe/ on build.
 * Loaded lazily by src/media/segmenter.ts only when a layer turns background removal on.
 */
function mediapipeWasm(): Plugin {
  const dir = resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];
  return {
    name: 'mediapipe-wasm',
    configureServer(server) {
      server.middlewares.use('/mediapipe', (req, res, next) => {
        const name = (req.url ?? '').replace(/^\//, '').split('?')[0];
        if (!files.includes(name)) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        res.end(readFileSync(resolve(dir, name)));
      });
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: 'asset', fileName: `mediapipe/${f}`, source: readFileSync(resolve(dir, f)) });
    },
  };
}

const API_PORT = Number(process.env.API_PORT ?? 8787);

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // Relative asset paths: the same build works on GitHub Pages (/<repo>/), a sub-folder, or the Node server root.
  base: './',
  plugins: [react(), mediapipeWasm()],
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${API_PORT}`,
    },
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // styles.test.ts reads src/styles.css via ?raw; without this Vitest stubs CSS as empty.
    css: true,
  },
});
