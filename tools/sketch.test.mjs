// 실행: node --test tools/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, CompileError } from '../src/sketch/compile.js';
import { createRuntime, IO, IN_SIZE } from '../src/sketch/runtime.js';
import { EXAMPLES } from '../src/sketch/examples.js';

function run(source, { loops = 0, buttons = 0, panel = 1 } = {}) {
  const io = new Int32Array(new SharedArrayBuffer(4 * (IO.IN + IN_SIZE))), fb = new Uint8Array(8192);
  io[IO.PANEL] = panel; io[IO.BUS] = 1; io[IO.BUTTONS] = buttons;
  let out = '', clock = 0;
  const s = new Function('$', compile(source))(createRuntime({ io, fb, print: (t) => { out += t; }, now: () => clock, sleep: (ms) => { clock += ms; } }));
  s.setup(); for (let i = 0; i < loops; i++) s.loop();
  return { out, io, fb, lit: fb.reduce((a, b) => a + b, 0) };
}
const expr = (body, extra = '') => run(`${extra} void setup(){ ${body}\n } void loop(){}`).out;

test('C의 정수 규칙', () => {
  assert.equal(expr('Serial.print(7/2); Serial.print(" "); Serial.print(-7/2); Serial.print(" "); Serial.print(7/2.0);'), '3 -3 3.50');
  assert.equal(expr('uint8_t a=250; a+=10; Serial.print(a); int b=2147483647; b++; Serial.print(" "); Serial.print(b);'), '4 -2147483648');
  assert.equal(expr('unsigned long t = 0; t -= 1; Serial.print(t); int i=3; Serial.print(i++); Serial.print(++i);'), '429496729535');
  assert.equal(expr('float f = 9.9; int n = f; Serial.print(n); Serial.print((int)3.7 * 2); Serial.print(255, HEX);'), '96FF');
});
test('제어문, 함수, 배열, static, #define', () => {
  assert.equal(expr('int s=0; for(int i=0;i<N;i++){ if(i==2) continue; s+=a[i]; } Serial.print(s); Serial.print(sq(5)); Serial.print(m[1][2]);', '#define N 4\nint a[N]={1,2,3,4}; const int m[2][3]={{1,2,3},{4,5,6}}; int sq(int x){ return x*x; }'), '7256');
  assert.equal(run('void setup(){} void loop(){ static int n = 5; n++; switch(n){ case 6: Serial.print("a"); break; case 7: Serial.print("b"); default: Serial.print("c"); } }', { loops: 3 }).out, 'abcc');
  assert.equal(expr('String s = "N"; s += 40; Serial.print(s + "!"); const char* w[] = {"one","two"}; Serial.print(w[1]); char c = \'A\'; Serial.print(c);'), 'N40!twoA');
  assert.equal(expr('int i = 0; while (true) { if (++i > 4) break; } do { i--; } while (i > 2); Serial.print(i > 1 && !(i == 3) ? 1 : 0);'), '1');
});
test('String에 글자와 소수 붙이기', () => {
  assert.equal(expr('String s = ""; char c = 104; s += c; s += \'i\'; s += 1.5; s = s + 2; Serial.print(s); String t = c; Serial.print(t); Serial.print(String(3.14159, 3)); Serial.print(String(255, HEX)); Serial.print(s == "hi1.502");'), 'hi1.502h3.142ff1');
});
test('잘못된 코드는 줄 번호와 함께 알립니다', () => {
  const at = (src) => { try { compile(src); } catch (e) { assert.ok(e instanceof CompileError, e.stack); return e.line; } return 'ok'; };
  assert.equal(at('void setup(){\n  int a = 1\n}\nvoid loop(){}'), 2);
  assert.equal(at('void setup(){\n  foo();\n}\nvoid loop(){}'), 2);
  assert.equal(at('void setup(){\n\n  x = 1;\n}\nvoid loop(){}'), 3);
  assert.equal(at('void setup(){}'), 1);
  assert.equal(at('void setup(){ int a = "글"; }\nvoid loop(){}'), 1);
  assert.throws(() => run('void setup(){ int a[2]; int i=2;\n a[i]=1; } void loop(){}'), /범위/);
  assert.throws(() => run('void setup(){ int z=0; Serial.print(1/z); } void loop(){}'), /0으로/);
});
test('스케치가 브라우저 기능에 닿지 못합니다', () => {
  for (const s of ['fetch("x");', 'self.close();', 'constructor;', 'Serial.constructor("x");', 'globalThis;', '__proto__;', 'toString();', 'Serial.toString();', 'int hasOwnProperty = constructor;'])
    assert.throws(() => compile(`void setup(){ ${s} } void loop(){}`), CompileError, s);
});
test('버튼, LED, 화면 연결', () => {
  const src = 'void setup(){ pinMode(PIN_BUTTON2, INPUT_PULLUP); pinMode(PIN_LED2, OUTPUT); } void loop(){ digitalWrite(PIN_LED2, digitalRead(PIN_BUTTON2) == LOW ? LED_STATE_ON : !LED_STATE_ON); }';
  assert.equal(run(src, { loops: 1, buttons: 2 }).io[IO.LEDS], 2); assert.equal(run(src, { loops: 1 }).io[IO.LEDS], 0);
  const screen = (a) => `Adafruit_SSD1306 oled(128,64,&Wire,-1,100000UL,100000UL); void setup(){ Wire.begin(); oled.begin(SSD1306_SWITCHCAPVCC, ${a}); oled.fillCircle(64,32,10,SSD1306_WHITE); oled.display(); } void loop(){}`;
  const ok = run(screen('0x3C')); assert.equal(ok.io[IO.READY], 1); assert.ok(ok.lit > 290 && ok.lit < 360, String(ok.lit));
  assert.equal(run(screen('0x3D')).io[IO.READY], 0); assert.equal(run(screen('0x3C'), { panel: 0 }).io[IO.READY], 0);
});
test('#ifdef', () => {
  assert.equal(expr('\n#ifdef NRF52840_XXAA\nstruct x;\n#else\nSerial.print(1);\n#endif\n#ifndef A\nSerial.print(2);\n#endif\n'), '12');
  assert.throws(() => compile('#ifdef A\nvoid setup(){}'), CompileError);
});
test('산타: 혼자 배달하고 피날레까지 갑니다', () => {
  const r = run(readFileSync(new URL('../src/sketch/santa.ino', import.meta.url), 'utf8'), { loops: 600 });
  assert.match(r.out, /HO HO HO 4/, r.out);
});
test('예제가 모두 돌아갑니다', () => { for (const e of EXAMPLES) { const r = run(e.code, { loops: 30, buttons: 1 }); assert.ok(r.lit > 0, e.name); } });
