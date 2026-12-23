// 128x64 흑백 화면. Adafruit GFX의 그리기 규칙을 따릅니다.
import { FONT } from './firmware-data.js';

export const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const font = bytes(FONT);

export class Screen {
  constructor(w = 128, h = 64) { Object.assign(this, { W: w, H: h, rotation: 0, cx: 0, cy: 0, size: 1, color: 1, bg: null, wrap: 1 }); this.fb = new Uint8Array(128 * 64); }
  width() { return this.rotation & 1 ? this.H : this.W; }
  height() { return this.rotation & 1 ? this.W : this.H; }
  clear() { this.fb.fill(0); }
  pixel(x, y, c = 1) {
    x |= 0; y |= 0;
    if (this.rotation === 1) [x, y] = [this.W - 1 - y, x];
    else if (this.rotation === 2) [x, y] = [this.W - 1 - x, this.H - 1 - y];
    else if (this.rotation === 3) [x, y] = [y, this.H - 1 - x];
    if (x >= 0 && x < 128 && y >= 0 && y < 64) this.fb[y * 128 + x] = c === 2 ? this.fb[y * 128 + x] ^ 1 : c;
  }
  rect(x, y, w, h, c) {
    const x0 = Math.max(x, 0), y0 = Math.max(y, 0), x1 = Math.min(x + w, this.width()), y1 = Math.min(y + h, this.height());
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.pixel(i, j, c);
  }
  bitmap(x, y, data, w, h, c = 1) {
    const row = (w + 7) >> 3;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (data[j * row + (i >> 3)] & (0x80 >> (i & 7))) this.pixel(x + i, y + j, c);
  }
  glyph(x, y, code, size, c = 1, bg = null) {
    for (let col = 0; col < 6; col++) {
      const line = col < 5 ? font[(code & 255) * 5 + col] : 0;
      for (let row = 0; row < 8; row++) { if (line & (1 << row)) this.rect(x + col * size, y + row * size, size, size, c); else if (bg !== null) this.rect(x + col * size, y + row * size, size, size, bg); }
    }
  }
  text(x, y, str, size = 1) { for (const ch of str) { this.glyph(x, y, ch.charCodeAt(0), size); x += 6 * size; } }
  write(str) {
    for (const b of new TextEncoder().encode(str)) { // 한글은 보드처럼 바이트로 깨져 보입니다
      if (b === 10) { this.cx = 0; this.cy += 8 * this.size; continue; }
      if (b === 13) continue;
      if (this.wrap && this.cx + 6 * this.size > this.width()) { this.cx = 0; this.cy += 8 * this.size; }
      this.glyph(this.cx, this.cy, b, this.size, this.color, this.bg); this.cx += 6 * this.size;
    }
  }
  /* 스케치에서 부르는 이름 */
  setCursor(x, y) { this.cx = x; this.cy = y; } getCursorX() { return this.cx; } getCursorY() { return this.cy; }
  setTextSize(s) { this.size = Math.max(1, s); } setTextColor(c, bg) { this.color = c; this.bg = bg === undefined || bg === c ? null : bg; }
  setTextWrap(w) { this.wrap = w; } setRotation(r) { this.rotation = r & 3; } fillScreen(c) { this.fb.fill(c ? 1 : 0); }
  drawPixel(x, y, c) { this.pixel(x, y, c); } fillRect(x, y, w, h, c) { this.rect(x, y, w, h, c); }
  drawFastHLine(x, y, w, c) { this.rect(x, y, w, 1, c); } drawFastVLine(x, y, h, c) { this.rect(x, y, 1, h, c); }
  drawBitmap(x, y, data, w, h, c) { this.bitmap(x, y, data, w, h, c); }
  drawRect(x, y, w, h, c) { this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c); this.rect(x, y + 1, 1, h - 2, c); this.rect(x + w - 1, y + 1, 1, h - 2, c); }
  drawLine(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = Math.min(dx - dy, 4000); n >= 0; n--) { this.pixel(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  arc(r, plot) { let f = 1 - r, dx = 1, dy = -2 * r, x = 0, y = r; plot(0, r); while (x < y) { if (f >= 0) { y--; dy += 2; f += dy; } x++; dx += 2; f += dx; plot(x, y); } }
  drawRoundRect(x, y, w, h, r, c) {
    r = Math.min(r, w >> 1, h >> 1); const x0 = x + r, x1 = x + w - 1 - r, y0 = y + r, y1 = y + h - 1 - r;
    this.arc(r, (a, b) => { for (const [i, j] of [[a, b], [b, a]]) { this.pixel(x0 - i, y0 - j, c); this.pixel(x1 + i, y0 - j, c); this.pixel(x0 - i, y1 + j, c); this.pixel(x1 + i, y1 + j, c); } });
    this.rect(x0 + 1, y, x1 - x0 - 1, 1, c); this.rect(x0 + 1, y + h - 1, x1 - x0 - 1, 1, c); this.rect(x, y0 + 1, 1, y1 - y0 - 1, c); this.rect(x + w - 1, y0 + 1, 1, y1 - y0 - 1, c);
  }
  fillRoundRect(x, y, w, h, r, c) {
    r = Math.min(r, w >> 1, h >> 1); const inset = new Map();
    this.arc(r, (a, b) => { inset.set(b, Math.max(inset.get(b) ?? 0, a)); inset.set(a, Math.max(inset.get(a) ?? 0, b)); });
    for (let j = 0; j < h; j++) { const d = j < r ? r - j : j > h - 1 - r ? j - (h - 1 - r) : 0, e = d ? r - (inset.get(d) ?? 0) : 0; this.rect(x + e, y + j, w - 2 * e, 1, c); }
  }
  drawCircle(x, y, r, c) { this.drawRoundRect(x - r, y - r, 2 * r + 1, 2 * r + 1, r, c); }
  fillCircle(x, y, r, c) { this.fillRoundRect(x - r, y - r, 2 * r + 1, 2 * r + 1, r, c); }
  drawTriangle(a, b, c, d, e, f, col) { this.drawLine(a, b, c, d, col); this.drawLine(c, d, e, f, col); this.drawLine(e, f, a, b, col); }
  fillTriangle(x0, y0, x1, y1, x2, y2, c) {
    const edges = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (let y = Math.max(Math.min(y0, y1, y2), 0), end = Math.min(Math.max(y0, y1, y2), this.height()); y <= end; y++) {
      const xs = []; for (const [a, b, d, e] of edges) { if (b === e) { if (y === b) xs.push(a, d); } else if (y >= Math.min(b, e) && y <= Math.max(b, e)) xs.push(Math.trunc(a + ((y - b) * (d - a)) / (e - b))); }
      const l = Math.min(...xs), r = Math.max(...xs); this.rect(l, y, r - l + 1, 1, c);
    }
  }
}
