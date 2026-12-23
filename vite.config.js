import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { defineConfig } from 'vite';

// 스케치 실행에 공유 메모리를 쓰므로 페이지를 격리합니다. vercel.json에도 같은 값이 있습니다.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
// Apple 공식 자료(local/)는 이 맥에서 띄운 서버만 내보냅니다. 빌드 결과에는 들어가지 않습니다.
const TYPES = { json: 'application/json', png: 'image/png', jpg: 'image/jpeg', glb: 'model/gltf-binary' };
const serveLocal = (server) => { server.middlewares.use('/apple-local', (req, res) => {
  const file = normalize(decodeURIComponent(req.url.split('?')[0])), path = join(import.meta.dirname, 'local', file), type = TYPES[path.split('.').pop()];
  if (file.includes('..') || !type || !existsSync(path)) { res.statusCode = 404; res.end(); return; }
  for (const h in headers) res.setHeader(h, headers[h]);
  res.setHeader('Content-Type', type); createReadStream(path).pipe(res);
}); };
export default defineConfig({
  plugins: [react(), tailwindcss(), { name: 'apple-local', configureServer: serveLocal, configurePreviewServer: serveLocal }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' }, server: { headers, host: 'localhost' }, preview: { headers, host: 'localhost' },
});
