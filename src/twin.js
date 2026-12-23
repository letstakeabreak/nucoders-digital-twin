// 트윈의 상태입니다. 화면(React)과 3D 장면이 같은 상태를 봅니다.
import { Firmware } from './firmware.js';
import { compile } from './sketch/compile.js';
import { IO, IN_SIZE } from './sketch/runtime.js';
import { EXAMPLES } from './sketch/examples.js';
import SANTA from './sketch/santa.ino?raw';
import { WIRES } from './wires.js';

export const fw = new Firmware();
const isolated = typeof SharedArrayBuffer !== 'undefined';
const io = isolated ? new Int32Array(new SharedArrayBuffer(4 * (IO.IN + IN_SIZE))) : null;
const fb = isolated ? new Uint8Array(new SharedArrayBuffer(128 * 64)) : null;

let state = {
  usb: true, wires: Object.fromEntries(WIRES.map((w) => [w.id, true])), ready: true, code: 'hello',
  source: localStorage.getItem('sketch') ?? EXAMPLES[0].code, uploaded: null, errorLine: 0,
  log: [{ kind: 'info', text: 'Arduino IDE에서 코드를 고치고 업로드하면 가상 보드에서 실행됩니다. help를 입력하면 명령을 볼 수 있습니다.' }],
  serial: { on: false, text: 'USB로 꽂은 보드의 산타나 트리를 모형에 비춥니다.' }, canSerial: !!navigator.serial,
};
const listeners = new Set();
export const getState = () => state;
export const subscribe = (f) => { listeners.add(f); return () => listeners.delete(f); };
const set = (patch) => { state = { ...state, ...patch }; if (io) { Atomics.store(io, IO.PANEL, powered() ? 1 : 0); Atomics.store(io, IO.BUS, signal() ? 1 : 0); } listeners.forEach((f) => f()); };

// 화면은 켜질 때 한 번만 초기화됩니다. 전원이 끊기면 다시 부팅해야 켜지고, 신호선만 빠지면 마지막 그림에 멈춥니다.
const powered = () => state.usb && state.wires.VDD && state.wires.GND;
export const signal = () => state.wires.SCK && state.wires.SDA;
export let bootAt = 0;

let worker = null;
function stopSketch() { worker?.terminate(); worker = null; }
const runs = () => state.code === 'sketch' || state.code === 'santa'; // 컴파일해서 돌리는 코드
let santa = null;
function startSketch() {
  stopSketch(); io.fill(0); fb.fill(0);
  Atomics.store(io, IO.PANEL, powered() ? 1 : 0); Atomics.store(io, IO.BUS, signal() ? 1 : 0);
  worker = new Worker(new URL('./sketch/worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.print) print(data.print);
    if (data.error) { log('error', `${data.line ? `${data.line}번째 줄: ` : ''}${data.error} 스케치가 멈췄습니다.`); set({ errorLine: data.line ?? 0 }); }
  };
  worker.postMessage({ js: state.code === 'santa' ? (santa ??= compile(SANTA)) : state.uploaded, io: io.buffer, fb: fb.buffer });
}

function boot() {
  fw.reset(); bootAt = performance.now() + 450; seen = -1;
  if (runs()) { set({ ready: false }); startSketch(); } else { stopSketch(); set({ ready: !!(powered() && signal()) }); }
}

/* 터미널 */
const log = (kind, text) => set({ log: [...state.log, { kind, text }].slice(-300) });
function print(text) {
  const lines = [...state.log]; const parts = text.split('\n');
  const last = lines.at(-1); if (last?.kind === 'serial' && last.open) lines[lines.length - 1] = { ...last, text: last.text + parts.shift(), open: parts.length === 0 };
  parts.forEach((t, i) => { if (i < parts.length - 1 || t) lines.push({ kind: 'serial', text: t, open: i === parts.length - 1 }); });
  set({ log: lines.slice(-300) });
}
const COMMANDS = {
  help: () => log('info', 'arduino-cli compile  코드 검사\narduino-cli upload  코드 검사 후 가상 보드에 업로드\nsend <글자>  스케치로 글자 보내기\nreset  보드 다시 시작\nclear  화면 지우기'),
  clear: () => set({ log: [] }), reset: () => actions.press(4),
};
let seen = -1;

export const actions = {
  toggleUsb() { set({ usb: !state.usb }); if (state.usb) boot(); else { stopSketch(); set({ ready: false }); } },
  toggleWire(id) { set({ wires: { ...state.wires, [id]: !state.wires[id] } }); if (!powered()) { if (io) Atomics.store(io, IO.READY, 0); set({ ready: false }); } },
  load(code) {
    if (code === 'santa' && !isolated) { log('error', '이 브라우저에서는 산타 코드를 실행할 수 없습니다. 최신 크롬이나 사파리에서 열어 주세요.'); return; }
    if (code === 'sketch' && !state.uploaded) { actions.upload(); return; } fw.load(code); set({ code }); boot();
  },
  press(i) {
    if (!state.usb) return;
    if (live) { if (i < 4) sendSerial(`${i + 1}\n`); return; } // 실물 화면을 비추는 동안에는 실물 버튼이 됩니다
    if (i === 4) { boot(); return; }
    if (runs()) { Atomics.or(io, IO.BUTTONS, 1 << i); return; }
    if (fw.press(i, performance.now())) sendSerial(`${i + 1}\n`);
  },
  release(i) { if (io && i < 4) Atomics.and(io, IO.BUTTONS, ~(1 << i)); },
  edit(source) { localStorage.setItem('sketch', source); set({ source, errorLine: 0 }); },
  verify() {
    try { const js = compile(state.source); set({ errorLine: 0 }); log('ok', '코드 검사를 마쳤습니다. 오류가 없습니다.'); return js; } catch (e) {
      if (!e.line) throw e;
      set({ errorLine: e.line }); log('error', `${e.line}번째 줄: ${e.message}`); return null;
    }
  },
  upload() {
    if (!isolated) { log('error', '이 브라우저에서는 스케치를 실행할 수 없습니다. 최신 크롬이나 사파리에서 열어 주세요.'); return; }
    const js = actions.verify(); if (!js) return;
    if (!state.usb) { log('error', '보드의 USB가 빠져 있습니다.'); return; }
    fw.load('sketch'); set({ uploaded: js, code: 'sketch' }); log('ok', '가상 보드에 올렸습니다.'); boot();
  },
  command(line) {
    const text = line.trim(); log('command', text); if (!text) return;
    if (/^arduino-cli\s+compile\b/.test(text)) actions.verify();
    else if (/^arduino-cli\s+upload\b/.test(text)) actions.upload();
    else if (text.startsWith('send ')) {
      if (!runs()) { log('error', '올린 스케치가 없습니다.'); return; }
      for (const b of new TextEncoder().encode(`${text.slice(5)}\n`)) { const h = Atomics.load(io, IO.IN_HEAD), n = (h + 1) % IN_SIZE; if (n === Atomics.load(io, IO.IN_TAIL)) break; Atomics.store(io, IO.IN + h, b); Atomics.store(io, IO.IN_HEAD, n); }
    } else if (Object.hasOwn(COMMANDS, text)) COMMANDS[text](); else log('error', `${text.split(' ')[0]} 명령은 없습니다. help를 입력해 보세요.`);
  },
  toggleSerial,
};

// V2 보드는 LED 앞에 신호를 뒤집는 칩(NC7WZ14)이 있어 핀이 LOW일 때 켜집니다. 회로도 5쪽과 실물 사진으로 확인했습니다.
/* 3D 장면이 매 프레임 부릅니다. 그릴 것이 바뀌면 화면 내용을, 아니면 null을 돌려줍니다 */
export function frame(now) {
  if (live) { const changed = live.fresh; live.fresh = false; return { lit: true, changed, fb: live.fb, invert: 0, leds: live.leds }; }
  const running = state.usb && now > bootAt;
  if (runs()) {
    if (io && !!Atomics.load(io, IO.READY) !== state.ready) set({ ready: !!Atomics.load(io, IO.READY) });
    const n = io ? Atomics.load(io, IO.FRAME) * 2 + Atomics.load(io, IO.INVERT) : 0, changed = n !== seen; seen = n;
    const bits = running && io ? Atomics.load(io, IO.LEDS) : 0;
    return { lit: running && state.ready, changed, fb, invert: n & 1, leds: [0, 1, 2, 3].map((i) => running && !(bits & (1 << i))) };
  }
  const changed = running && fw.update(now) && signal();
  return { lit: running && state.ready, changed, fb: fw.screen.fb, invert: 0, leds: fw.leds.map((high) => running && !high) };
}

/* 실제 보드와 맞추기 (Web Serial) */
let port = null, reader = null;
// 산타 코드는 실물 화면을 "FB<LED 한 자리><1024바이트>" 한 줄로 보냅니다. 바이트 하나가 세로 8픽셀입니다
let live = null;
function mirror(line) {
  if (!/^FB[\dA-F]{2049}$/.test(line)) return false;
  const first = !live; live ??= { fb: new Uint8Array(8192) };
  const bits = parseInt(line[2], 16); live.leds = [0, 1, 2, 3].map((i) => !!(bits & (1 << i)));
  for (let i = 0; i < 1024; i++) { const v = parseInt(line.substr(3 + i * 2, 2), 16); for (let b = 0; b < 8; b++) live.fb[((i >> 7) * 8 + b) * 128 + (i & 127)] = (v >> b) & 1; }
  live.fresh = true;
  if (first) { stopSketch(); set({ code: 'santa', live: true }); say('실물 화면을 그대로 비추고 있습니다.'); }
  return true;
}
const say = (text, on = !!port) => set({ serial: { on, text } });
async function sendSerial(text) {
  if (!port?.writable || port.writable.locked) return;
  const w = port.writable.getWriter();
  try { await w.write(new TextEncoder().encode(text)); } catch { /* 케이블이 빠지면 읽는 쪽에서 정리합니다 */ } finally { w.releaseLock(); }
}
async function toggleSerial() {
  if (port) { await reader?.cancel(); return; }
  try {
    const p = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x239a }] });
    await p.open({ baudRate: 115200 }); port = p;
  } catch (e) { say(e.name === 'NotFoundError' ? '보드를 고르지 않았습니다.' : '보드를 열지 못했습니다. 시리얼 모니터를 닫고 다시 연결해 주세요.'); return; }
  say('보드와 연결했습니다. 산타나 트리 코드가 올라간 보드라면 곧 같은 모습이 됩니다.');
  const decoder = new TextDecoder(); let buffer = '';
  reader = port.readable.getReader();
  try {
    await sendSerial('?\n');
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      const lines = (buffer + decoder.decode(value, { stream: true })).split('\n'); buffer = lines.pop().slice(-4096);
      for (const line of lines) if (mirror(line.trim())) continue; else if (line.startsWith('HO HO HO')) log('serial', line.trim()); else if (fw.sync(line.trim(), performance.now())) { if (state.code !== 'tree') { stopSketch(); set({ code: 'tree', ready: !!(powered() && signal()) }); } say('실제 보드와 같은 트리를 보여 주고 있습니다.'); }
    }
  } catch { /* 케이블이 빠진 경우입니다 */ }
  reader.releaseLock(); const p = port; port = null; await p.close().catch(() => {});
  if (live) { live = null; set({ live: false }); boot(); }
  say('실제 보드와 연결이 끊겼습니다.');
}
set({});

export function statusText(s) {
  if (s.live) return '실물 보드의 화면을 그대로 비추고 있습니다.';
  if (!s.usb) return 'USB가 빠져 있어 보드가 꺼져 있습니다.';
  const out = WIRES.filter((w) => !s.wires[w.id]);
  if (out.length) {
    const what = out.length > 1 ? `선 ${out.length}개가` : `${out[0].name} 선이`;
    return `${what} 빠져 ${s.wires.VDD && s.wires.GND && s.ready ? '화면이 마지막 그림에 멈췄습니다.' : '화면이 꺼져 있습니다.'}`;
  }
  if (s.code === 'santa') return s.ready ? '산타가 선물을 배달하고 있습니다. 버튼 1로 떨어뜨려 보세요.' : '산타가 준비하고 있습니다.';
  if (s.code === 'sketch') return s.ready ? '직접 쓴 코드가 실행되고 있습니다.' : '코드는 실행 중이지만 화면이 켜지지 않았습니다.';
  if (!s.ready) return '선은 모두 이어졌습니다. RESET을 누르면 화면이 켜집니다.';
  return s.code === 'tree' ? '트리가 켜져 있습니다. 보드 버튼으로 바꿔 보세요.' : '화면에 Hello NU40이 켜져 있습니다.';
}
