// 스케치 화면을 두 색 그대로 PPM 한 장에 모아 봅니다. 실행: node tools/preview.mjs <스케치> <출력.ppm> [반복 횟수:버튼 ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from '../src/sketch/compile.js';
import { createRuntime, IO, IN_SIZE } from '../src/sketch/runtime.js';
const [src, out, ...shots] = process.argv.slice(2);
const io = new Int32Array(new SharedArrayBuffer(4 * (IO.IN + IN_SIZE))), fb = new Uint8Array(8192); io[IO.PANEL] = io[IO.BUS] = 1;
let clock = 0, n = 0, text = '';
const s = new Function('$', compile(readFileSync(src, 'utf8')))(createRuntime({ io, fb, print: (t) => { text += t; }, now: () => clock, sleep: (ms) => { clock += ms; } }));
s.setup();
const K = 4, cols = 3, rows = Math.ceil(shots.length / cols), W = cols * (128 * K + 16), H = rows * (64 * K + 16), img = Buffer.alloc(W * H * 3, 60);
shots.forEach((shot, i) => {
  const [at, button] = shot.split(':').map(Number);
  while (n < at) { s.loop(); n++; }
  if (button) { io[IO.BUTTONS] = 1 << (button - 1); s.loop(); io[IO.BUTTONS] = 0; n++; }
  const x0 = (i % cols) * (128 * K + 16) + 8, y0 = Math.floor(i / cols) * (64 * K + 16) + 8;
  for (let y = 0; y < 64 * K; y++) for (let x = 0; x < 128 * K; x++) {
    const on = fb[Math.floor(y / K) * 128 + Math.floor(x / K)] && x % K < K - 1 && y % K < K - 1, p = ((y0 + y) * W + x0 + x) * 3;
    const c = !on ? [4, 5, 8] : y < 16 * K ? [255, 232, 58] : [79, 227, 255]; img[p] = c[0]; img[p + 1] = c[1]; img[p + 2] = c[2];
  }
});
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), img])); console.log(`${(clock / 1000).toFixed(1)}초`, text.trim().replaceAll('\n', ', '));
