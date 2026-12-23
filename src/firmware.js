// 128x64 SSD1306 화면과 키트 펌웨어 두 개(화면 테스트, 트리)를 같은 규칙으로 흉내 냅니다.
import { TREES, STARS } from './firmware-data.js';
import { Screen, bytes } from './screen.js';

const trees = TREES.map((t) => ({ ...t, bmp: bytes(t.bmp) }));
const stars = STARS.map((s) => ({ ...s, bmp: bytes(s.bmp) }));
export const LIGHT_NAMES = ['ON', 'TWINKLE', 'CHASE', 'OFF'];
const BALL_ON = [0x70, 0xb8, 0xf8, 0xf8, 0x70];
const BALL_OFF = [0x70, 0x88, 0x88, 0x88, 0x70];

export class Firmware {
  constructor() { this.screen = new Screen(); this.leds = [false, false, false, false]; this.load('hello'); }

  load(name) { this.name = name; this.reset(); }

  reset() {
    this.tree = 0; this.star = 0; this.light = 1; this.tick = 0; this.label = ''; this.labelUntil = 0; this.lastFrame = -1e9;
    this.bulbs = new Array(32).fill(false);
    this.leds = [false, false, false, false];
    this.screen.rotation = this.name === 'tree' ? 1 : 0; this.screen.clear();
  }

  // 버튼 0, 1, 2. 바뀐 것이 있으면 true
  press(i, now) {
    if (this.name !== 'tree' || i > 2) return false;
    if (i === 0) { this.tree = (this.tree + 1) % trees.length; this.label = trees[this.tree].name; }
    if (i === 1) { this.star = (this.star + 1) % stars.length; this.label = stars[this.star].name; }
    if (i === 2) { this.light = (this.light + 1) % 4; this.label = LIGHT_NAMES[this.light]; }
    this.labelUntil = now + 1200; this.lastFrame = -1e9;
    return true;
  }

  // 실제 보드가 보낸 "STATE D0 S1 L2 ..." 반영
  sync(line, now) {
    const m = line.match(/^STATE D(\d+) S(\d+) L(\d+)/);
    if (!m) return false;
    const [tree, star, light] = m.slice(1).map(Number);
    if (tree >= trees.length || light > 3) return false;
    if (this.name !== 'tree') this.load('tree');
    this.tree = tree; this.star = Math.min(star, stars.length - 1); this.light = light;
    this.labelUntil = now; this.lastFrame = -1e9;
    return true;
  }

  // 화면이 바뀌었으면 true
  update(now) {
    if (now - this.lastFrame < 80) return false;
    this.lastFrame = now; this.tick++;
    if (this.name === 'hello') { this.drawHello(); return true; }
    if (this.name !== 'tree') return false;
    this.updateLights(); this.drawTree(now);
    return true;
  }

  drawHello() { const s = this.screen; s.clear(); s.text(4, 16, 'Hello', 2); s.text(4, 38, 'NU40', 2); }

  updateLights() {
    const step = this.tick >> 1;
    for (let i = 0; i < 32; i++) {
      if (this.light === 0) this.bulbs[i] = true;
      else if (this.light === 1) { if (Math.random() < 0.15) this.bulbs[i] = !this.bulbs[i]; }
      else this.bulbs[i] = this.light === 2 && (i + step) % 3 === 0;
    }
    // 핀에 쓰는 값입니다. 실제 밝기는 twin.js에서 뒤집힙니다
    this.leds = [0, 1, 2, 3].map((i) => (this.light === 0 ? true : this.light === 1 ? this.bulbs[i * 3] : this.light === 2 && step % 4 === i));
  }

  drawTree(now) {
    const s = this.screen, t = trees[this.tree], dy = t.dy;
    s.clear(); s.bitmap(0, dy, t.bmp, 64, 128);
    const cross = (x, y, c) => { s.pixel(x - 1, y, c); s.pixel(x + 1, y, c); s.pixel(x, y - 1, c); s.pixel(x, y + 1, c); };
    t.lights.forEach(([x, y0, small], i) => {
      const y = y0 + dy, on = this.bulbs[i];
      if (small) { s.rect(x - 1, y - 1, 3, 3, 0); s.pixel(x, y); if (on) cross(x, y, 1); }
      else if (t.filled) { if (on) { s.pixel(x, y, 0); cross(x, y, 0); } }
      else { s.rect(x - 2, y - 2, 5, 5, 0); s.bitmap(x - 2, y - 2, on ? BALL_ON : BALL_OFF, 5, 5); }
    });
    const star = stars[this.star].bmp, x0 = t.starX - 12, y0 = t.starY + dy - 12;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s.bitmap(x0 + i, y0 + j, star, 25, 25, 0);
    s.bitmap(x0, y0, star, 25, 25);
    if (now < this.labelUntil) { s.rect(0, 113, 64, 15, 0); s.text(Math.floor((64 - this.label.length * 6) / 2), 117, this.label); }
  }
}
