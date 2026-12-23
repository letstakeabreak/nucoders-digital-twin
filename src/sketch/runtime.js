// 컴파일한 스케치가 부르는 보드 기능입니다. 화면과 입출력은 공유 메모리(io, fb)로 3D 보드와 주고받습니다.
import { Screen } from '../screen.js';

// io 칸 번호
export const IO = { BUTTONS: 0, LEDS: 1, FRAME: 2, READY: 3, PANEL: 4, BUS: 5, INVERT: 6, IN_HEAD: 7, IN_TAIL: 8, SLEEP: 9, IN: 10 };
export const IN_SIZE = 256;
const BUTTON_PINS = [11, 12, 24, 25], LED_PINS = [13, 14, 15, 16];

export function createRuntime({ io, fb, print, now, sleep }) {
  const start = now(), pins = new Map();
  const format = (v, type, base) => {
    if (type === 'float') return Number(v).toFixed(base ?? 2);
    if (type === 'char') return String.fromCharCode(v & 255);
    if (typeof v === 'number') return base && base !== 10 ? (v >>> 0).toString(base).toUpperCase() : String(v);
    return v;
  };
  const error = (line, message) => Object.assign(new Error(message), { line });
  const led = (pin, on) => { const i = LED_PINS.indexOf(pin); if (i >= 0) (on ? Atomics.or : Atomics.and)(io, IO.LEDS, on ? 1 << i : ~(1 << i)); };
  const millis = () => (now() - start) >>> 0;

  const display = (w = 128, h = 64, _wire, _reset, clock = 400000) => {
    const s = new Screen(w, h), frameMs = (1024 * 9 * 1.03 * 1000) / clock; // I2C로 1024바이트를 보내는 시간
    return Object.assign(s, {
      begin(_vcc, address = 0x3c) {
        // 화면이 0x3C에 있고 선이 모두 이어져 있을 때만 켜집니다
        if (address === 0x3c && Atomics.load(io, IO.PANEL) && Atomics.load(io, IO.BUS)) Atomics.store(io, IO.READY, 1);
        return 1;
      },
      clearDisplay() { s.clear(); },
      display() { if (Atomics.load(io, IO.BUS)) { fb.set(s.fb); Atomics.add(io, IO.FRAME, 1); } sleep(frameMs); },
      invertDisplay(v) { Atomics.store(io, IO.INVERT, v ? 1 : 0); }, dim() {},
      print(v, type, base) { s.write(format(v, type, base)); }, println(v, type, base) { s.write(`${format(v, type, base)}\n`); },
    });
  };

  return {
    display,
    pinMode(pin, mode) { pins.set(pin, mode); }, ledOn: (p) => led(p, 1), ledOff: (p) => led(p, 0),
    digitalWrite: (pin, v) => led(pin, v), analogWrite: (pin, v) => led(pin, v > 127),
    digitalRead(pin) { const i = BUTTON_PINS.indexOf(pin); if (i < 0) return 0; return Atomics.load(io, IO.BUTTONS) & (1 << i) ? 0 : pins.get(pin) === 2 ? 1 : 0; },
    analogRead: () => Math.floor(Math.random() * 1024),
    delay: sleep, delayMicroseconds: (us) => us >= 1000 && sleep(us / 1000), millis, micros: () => ((now() - start) * 1000) >>> 0,
    random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a))) | 0, randomSeed() {},
    sin: Math.sin, cos: Math.cos, tan: Math.tan, atan2: Math.atan2, sqrt: Math.sqrt, pow: Math.pow, floor: Math.floor, ceil: Math.ceil, round: (v) => Math.sign(v) * Math.round(Math.abs(v)),
    abs: Math.abs, min: Math.min, max: Math.max, constrain: (v, a, b) => Math.min(Math.max(v, a), b), map: (v, a, b, c, d) => (Math.trunc(((v - a) * (d - c)) / (b - a)) + c) | 0,
    strlen: (s) => s.length, F: (s) => s,
    str: (v) => String(v), chr: (v) => String.fromCharCode(v & 255), fixed: (v) => v.toFixed(2),
    num: (v, base) => (!Number.isInteger(v) ? v.toFixed(base) : base ? (base === 10 ? String(v) : (v >>> 0).toString(base)) : String(v)), char: (s, i) => s.charCodeAt(i) || 0,
    text: { length: (s) => s.length, charAt: (s, i) => s.charCodeAt(i) || 0, substring: (s, a, b) => s.substring(a, b), indexOf: (s, x) => s.indexOf(typeof x === 'number' ? String.fromCharCode(x) : x), toInt: (s) => parseInt(s, 10) | 0 },
    div(a, b, line) { if (b === 0) throw error(line, '0으로 나누었습니다.'); return Math.trunc(a / b); },
    mod(a, b, line) { if (b === 0) throw error(line, '0으로 나누었습니다.'); return a % b; },
    at(i, n, line) { if (i < 0 || i >= n) throw error(line, `배열 범위를 벗어났습니다. 칸은 0부터 ${n - 1}까지입니다.`); return i; },
    post: (old) => old,
    array(sizes, init, zero) { const make = (d, from) => Array.from({ length: sizes[d] ?? from?.length ?? 0 }, (_, i) => (d + 1 < sizes.length ? make(d + 1, from?.[i]) : from?.[i] ?? zero)); return make(0, init); },
    Wire: { begin() {}, setClock() {}, setPins() {} },
    Serial: {
      begin() {}, flush() {}, setTimeout() {},
      print(v, type, base) { print(format(v, type, base)); }, println(v, type, base) { print(`${format(v, type, base)}\n`); },
      available: () => (Atomics.load(io, IO.IN_HEAD) - Atomics.load(io, IO.IN_TAIL) + IN_SIZE) % IN_SIZE,
      read() { const t = Atomics.load(io, IO.IN_TAIL); if (t === Atomics.load(io, IO.IN_HEAD)) return -1; const c = Atomics.load(io, IO.IN + t); Atomics.store(io, IO.IN_TAIL, (t + 1) % IN_SIZE); return c; },
    },
  };
}
