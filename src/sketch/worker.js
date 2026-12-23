import { createRuntime, IO } from './runtime.js';

onmessage = ({ data }) => {
  const io = new Int32Array(data.io), fb = new Uint8Array(data.fb);
  let text = '', sent = performance.now();
  const flush = () => { if (text) postMessage({ print: text }); text = ''; sent = performance.now(); };
  const sleep = (ms) => { flush(); if (ms > 0) Atomics.wait(io, IO.SLEEP, 0, ms); };
  const print = (s) => { text += s; if (text.length > 2000) { flush(); Atomics.wait(io, IO.SLEEP, 0, 20); } else if (performance.now() - sent > 50) flush(); };
  try {
    const sketch = new Function('$', `"use strict";${data.js}`)(createRuntime({ io, fb, print, now: () => performance.now(), sleep }));
    sketch.setup();
    for (;;) { sketch.loop(); sleep(1); }
  } catch (e) { flush(); postMessage({ error: e instanceof RangeError ? '함수가 자기 자신을 너무 많이 불렀습니다.' : e.message, line: e.line }); }
};
