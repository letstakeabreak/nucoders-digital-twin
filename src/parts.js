// 부품 모델입니다. 1단위 = 1mm, 빵판 윗면이 y = 0입니다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PITCH = 2.54;
export const COLS = 63;
export const DESK_Y = -8.5;
export const colX = (n) => (n - (COLS + 1) / 2) * PITCH;
export const rowZ = { a: 13.97, b: 11.43, c: 8.89, d: 6.35, e: 3.81, f: -3.81, g: -6.35, h: -8.89, i: -11.43, j: -13.97 };
const SPARE = ['#c9252b', '#e8701a', '#edc31c', '#2f9a48', '#2060c4', '#6b4026'];

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...o });
const gold = phys('#d9aa4a', { metalness: 1, roughness: 0.28 });
const steel = phys('#dcdde0', { metalness: 0.9, roughness: 0.32, envMapIntensity: 1.5 });
const blackPlastic = phys('#17181a', { roughness: 0.55 });

function mesh(geometry, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}

function canvasTexture(w, h, scale, draw) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d'); g.scale(scale, scale); draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

function decal(w, h, texture, material, x, y, z, parent) {
  const m = mesh(new THREE.PlaneGeometry(w, h), Object.assign(material, { map: texture }), x, y, z, parent);
  m.rotation.x = -Math.PI / 2; m.castShadow = false;
  return m;
}

function instances(geometry, material, points, parent) {
  const m = new THREE.InstancedMesh(geometry, material, points.length), t = new THREE.Matrix4();
  points.forEach(([x, y, z], i) => m.setMatrixAt(i, t.makeTranslation(x, y, z)));
  m.castShadow = m.receiveShadow = true; parent.add(m);
  return m;
}

/* ---------- 빵판 ---------- */
export function makeBreadboard() {
  const g = new THREE.Group(), W = 165.1, D = 54.6;
  const abs = phys('#edeeeb', { roughness: 0.38, clearcoat: 0.2, clearcoatRoughness: 0.45 });
  const molded = abs.clone(); molded.vertexColors = true;
  const railCols = Array.from({ length: COLS - 4 }, (_, i) => i + 3).filter((n) => (n - 3) % 6 !== 5);
  const slab = (z0, z1, holes) => {
    const shape = new THREE.Shape([[-W / 2, -z1], [W / 2, -z1], [W / 2, -z0], [-W / 2, -z0]].map(([x, y]) => new THREE.Vector2(x, y)));
    const h = 0.78;
    holes.forEach(([x, z]) => shape.holes.push(new THREE.Path([[x - h, -z - h], [x - h, -z + h], [x + h, -z + h], [x + h, -z - h]].map(([a, b]) => new THREE.Vector2(a, b)))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 3, bevelThickness: 0.35, bevelSize: 0.26, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, -3.35, 0);
    // 구멍 안쪽은 깊어질수록 어둡게 칠합니다
    const p = geo.attributes.position, shade = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const inside = Math.abs(p.getX(i)) < W / 2 - 0.5 && p.getZ(i) > z0 + 0.5 && p.getZ(i) < z1 - 0.5;
      shade.fill(!inside || p.getY(i) > -0.1 ? 1 : p.getY(i) > -1 ? 0.5 : 0.02, i * 3, i * 3 + 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    mesh(geo, molded, 0, 0, 0, g);
  };
  const cols = Array.from({ length: COLS }, (_, i) => i + 1);
  const grid = (rows) => cols.flatMap((n) => rows.map((r) => [colX(n), rowZ[r]]));
  const rail = (zs) => railCols.flatMap((n) => zs.map((z) => [colX(n), z]));
  slab(1.9, 18.2, grid(['a', 'b', 'c', 'd', 'e']));
  slab(-18.2, -1.9, grid(['f', 'g', 'h', 'i', 'j']));
  slab(18.8, D / 2 - 0.3, rail([20.9, 23.44]));
  slab(-D / 2 + 0.3, -18.8, rail([-20.9, -23.44]));
  mesh(new RoundedBoxGeometry(W + 0.5, 5.2, D, 3, 0.5), abs, 0, DESK_Y + 2.6, 0, g);
  // 구멍 안쪽 금속 접점
  mesh(new THREE.PlaneGeometry(W - 2, D - 2), phys('#0e0e0d', { roughness: 0.9 }), 0, -3.2, 0, g).rotation.x = -Math.PI / 2;
  const clips = [...grid(Object.keys(rowZ)), ...rail([20.9, 23.44, -20.9, -23.44])];
  instances(new THREE.BoxGeometry(0.22, 1.6, 1.1), steel, clips.flatMap(([x, z]) => [[x - 0.4, -2.4, z], [x + 0.4, -2.4, z]]), g);
  const print = canvasTexture(W, D, 22, (c) => {
    c.translate(W / 2, D / 2); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#55534e'; c.font = '500 1.5px Helvetica, Arial, sans-serif';
    for (const n of cols) if (n === 1 || n % 5 === 0) { c.fillText(n, colX(n), rowZ.j - 2.35); c.fillText(n, colX(n), rowZ.a + 2.35); }
    for (const r in rowZ) for (const s of [-1, 1]) {
      c.save(); c.translate(s * (colX(COLS) + 1.95), rowZ[r]); c.rotate(-Math.PI / 2); c.fillText(r, 0, 0); c.restore();
    }
    // 전원 줄은 양쪽 모두 앞에서 볼 때 파랑(-)이 앞, 빨강(+)이 뒤입니다
    for (const [z, zs, color, sign] of [[25.1, 23.44, '#3f8fd0', '-'], [19.35, 20.9, '#d2476a', '+'], [-19.35, -20.9, '#3f8fd0', '-'], [-25.1, -23.44, '#d2476a', '+']]) {
      c.strokeStyle = c.fillStyle = color; c.lineWidth = 0.32;
      c.beginPath(); c.moveTo(colX(3) - 1, z); c.lineTo(colX(COLS - 2) + 1, z); c.stroke();
      c.font = '500 3.2px Helvetica, Arial, sans-serif';
      for (const e of [-1, 1]) c.fillText(sign, e * 79.4, zs);
    }
  });
  decal(W, D, print, new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.02, 0, g);
  return g;
}

/* ---------- NU40-DK Basic V2 ---------- */
// 공식 정면 이미지(1600x419 기준 좌표)를 mm로 옮깁니다.
const px = (x) => colX(1) + (x - 56.3) / (50.13 / PITCH);
const pz = (y) => rowZ.h + (y - 36.5) * (17.78 / 346);
const PCB_Y = 2.5 + 1.6;

export function makeBoard(texture, onPress) {
  const g = new THREE.Group();
  const top = phys('#ffffff', { map: texture, roughness: 0.5, specularIntensity: 0.55 });
  // 윗면에 이미지의 같은 자리를 입힌 상자
  const part = (x0, y0, x1, y1, h, side, y = PCB_Y, topMat = top) => {
    const geo = new THREE.BoxGeometry(px(x1) - px(x0), h, pz(y1) - pz(y0));
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 8; i < 12; i++) uv.setXY(i, (pos.getX(i) > 0 ? x1 : x0) / 1600, 1 - (pos.getZ(i) > 0 ? y1 : y0) / 419);
    return mesh(geo, [side, side, topMat, side, side, side], (px(x0) + px(x1)) / 2, y + h / 2, (pz(y0) + pz(y1)) / 2, g);
  };
  const box = (x0, y0, x1, y1, h, m, y = PCB_Y) => mesh(new RoundedBoxGeometry(px(x1) - px(x0), h, pz(y1) - pz(y0), 2, 0.12), m, (px(x0) + px(x1)) / 2, y + h / 2, (pz(y0) + pz(y1)) / 2, g);
  const mask = phys('#0c0e0d', { roughness: 0.45 }), ic = phys('#1c1d1f', { roughness: 0.7 }), cap = phys('#a57a3c', { roughness: 0.55 }), res = phys('#232426', { roughness: 0.5 });
  const cream = phys('#d8d4c6', { roughness: 0.6 });
  part(18, 1, 1583, 418, 1.6, mask, 2.5);

  // 핀 헤더
  const pins = Array.from({ length: 31 }, (_, i) => colX(i + 1)).flatMap((x) => [rowZ.h, rowZ.c].map((z) => [x, 0, z]));
  for (const z of [rowZ.h, rowZ.c]) mesh(new THREE.BoxGeometry(31 * PITCH, 2.5, 2.5), blackPlastic, colX(16), 1.25, z, g);
  instances(new THREE.BoxGeometry(0.6, 9.6, 0.6), steel, pins.map(([x, , z]) => [x, 0.4, z]), g);
  instances(new THREE.SphereGeometry(0.84, 18, 12).scale(1, 0.72, 1), phys('#b9bbbf', { metalness: 1, roughness: 0.24 }), pins.map(([x, , z]) => [x, PCB_Y + 0.25, z]), g);

  // 납작한 부품: [x0, y0, x1, y1, 높이, 옆면]
  [[208, 72, 296, 110, 2.1, ic], [208, 113, 296, 152, 2.1, ic], [97, 62, 140, 92, 1.1, ic], [312, 170, 360, 212, 0.8, ic], [448, 195, 492, 242, 0.8, ic],
    [562, 208, 596, 238, 0.7, ic], [203, 216, 240, 249, 0.9, ic], [530, 139, 558, 198, 0.7, res], [195, 167, 233, 189, 0.6, res],
    [29, 312, 50, 356, 1.2, cap], [55, 312, 76, 356, 1.2, cap], [81, 314, 104, 358, 1.2, res], [178, 260, 199, 303, 1.2, cap], [206, 278, 226, 326, 1.2, res],
    [374, 193, 416, 215, 1.1, cap], [308, 217, 352, 239, 1.1, cap], [373, 222, 393, 265, 1.1, cap],
    [874, 80, 912, 114, 1.3, ic], [874, 126, 912, 160, 1.3, ic], [824, 64, 852, 90, 0.9, ic], [824, 148, 852, 172, 0.9, ic],
    [1186, 80, 1219, 138, 0.8, steel], [1120, 78, 1141, 92, 0.5, res], [1197, 254, 1213, 290, 0.8, ic],
    [1161, 70, 1175, 92, 0.6, cap], [1161, 116, 1175, 138, 0.6, cap], [1192, 146, 1206, 168, 0.6, cap], [1210, 146, 1224, 168, 0.6, cap],
    [1198, 222, 1212, 244, 0.6, cap], [1280, 320, 1294, 342, 0.6, cap], [1298, 320, 1312, 342, 0.6, cap], [648, 188, 672, 200, 0.5, res], [648, 206, 672, 218, 0.5, res],
  ].forEach((a) => part(...a));

  // 배터리 커넥터 J2, Qwiic J3
  part(352, 64, 518, 122, 3.4, cream);
  box(388, 66, 478, 134, 4.3, ic);
  [418, 442].forEach((x) => box(x - 5, 74, x + 5, 92, 0.5, gold, PCB_Y + 4.2));
  part(576, 66, 638, 196, 2.9, ic);

  // LED: P0.13부터 P0.16까지 초록, 전원 빨강
  const led = (x0, y0, x1, y1, color) => {
    const body = phys('#ffffff', { map: texture, roughness: 0.25, emissive: color, emissiveIntensity: 0 });
    part(x0, y0, x1, y1, 0.7, cream, PCB_Y, body);
    return (on) => { body.emissiveIntensity = on ? 1.5 : 0; };
  };
  const lamp = (x, y, color) => { const l = new THREE.PointLight(color, 0, 30, 2); l.position.set(px(x), PCB_Y + 4, pz(y)); g.add(l); return l; };
  const greens = [75, 106, 137, 167].map((y) => led(778, y - 11, 806, y + 11, '#3dff4a')), green = lamp(792, 121, '#3dff4a');
  const leds = (on) => { greens.forEach((set, i) => set(on[i])); green.intensity = on.filter(Boolean).length * 40; };
  const powerLed = led(566, 266, 594, 288, '#ff2a1c'), red = lamp(580, 277, '#ff2a1c');
  const chargeLed = led(473, 266, 499, 288, '#ff9a1f'), amber = lamp(486, 277, '#ff9a1f');
  const power = (on) => { powerLed(on); chargeLed(on); red.intensity = on ? 40 : 0; amber.intensity = on ? 22 : 0; };

  // USB-C 단자
  const shellShape = (w, h, r) => { const s = new THREE.Shape(); s.absarc(w / 2 - r, 0, h / 2, -Math.PI / 2, Math.PI / 2); s.absarc(-w / 2 + r, 0, h / 2, Math.PI / 2, Math.PI * 1.5); s.closePath(); return s; };
  const shell = shellShape(8.94, 3.2, 1.6); shell.holes.push(new THREE.Path(shellShape(8.34, 2.6, 1.3).getPoints(16)));
  const shellGeo = new THREE.ExtrudeGeometry(shell, { depth: 7.6, bevelEnabled: false, curveSegments: 16 });
  const usbZ = pz(209), usbY = PCB_Y + 1.6;
  mesh(shellGeo, steel, px(7), usbY, usbZ, g).rotation.y = Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.4, 2.7, 8.4), ic, px(7) + 7.3, usbY, usbZ, g);
  mesh(new THREE.BoxGeometry(5.6, 0.7, 6.6), ic, px(7) + 4.4, usbY, usbZ, g);

  // 누름 버튼
  const capGeo = new THREE.CylinderGeometry(0.98, 1.02, 0.9, 32);
  const buttons = [[652, 306], [745, 306], [837, 306], [929, 308], [1136, 308]].map(([x, y], i) => {
    const b = new THREE.Group(); b.userData.press = i; b.position.set(px(x), PCB_Y, pz(y)); g.add(b);
    mesh(new RoundedBoxGeometry(3.5, 1.3, 3.5, 3, 0.25), phys('#e9e9e6', { roughness: 0.4 }), 0, 0.65, 0, b);
    mesh(new THREE.BoxGeometry(2.9, 0.18, 2.9), steel, 0, 1.36, 0, b);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(new THREE.BoxGeometry(0.75, 0.25, 0.8), steel, sx * 1.1, 0.13, sz * 2.05, b);
    b.userData.cap = mesh(capGeo, phys('#1a1b1c', { roughness: 0.45 }), 0, 1.75, 0, b);
    return b;
  });
  const press = (i) => { buttons[i].userData.cap.position.y = 1.4; setTimeout(() => { buttons[i].userData.cap.position.y = 1.75; }, 130); onPress(i); };

  // 디버그 커넥터
  const wall = (x0, y0, x1, y1, h = 5.4) => box(x0, y0, x1, y1, h, blackPlastic);
  wall(992, 82, 1092, 335, 1.2); wall(992, 82, 1006, 335); wall(1078, 82, 1092, 335); wall(992, 82, 1092, 97); wall(992, 320, 1092, 335);
  instances(new THREE.BoxGeometry(0.45, 4.2, 0.45), steel, [159, 184, 209, 234, 259].flatMap((y) => [1030, 1055].map((x) => [px(x), PCB_Y + 2.6, pz(y)])), g);

  // 무선 모듈
  part(1258, 106, 1583, 311, 0.8, mask);
  box(1269, 116, 1492, 303, 1.7, phys('#dedbd0', { metalness: 0.85, roughness: 0.36, envMapIntensity: 1.7 }), PCB_Y + 0.8);
  part(1544, 178, 1576, 234, 1.1, cream, PCB_Y + 0.8);
  const etch = canvasTexture(11, 9.4, 40, (c) => {
    c.fillStyle = 'rgba(70,68,62,0.8)'; c.textAlign = 'center'; c.font = '700 1.9px Helvetica, Arial, sans-serif'; c.fillText('NU-40', 5.5, 3.4);
    c.font = '700 2px Helvetica, Arial, sans-serif'; c.fillText('NUCODE', 5.5, 6.1); c.font = '500 1px Helvetica, Arial, sans-serif'; c.fillText('in Korea', 5.5, 7.7);
  });
  decal(11, 9.4, etch, new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, metalness: 0.4 }), (px(1269) + px(1492)) / 2, PCB_Y + 2.52, (pz(116) + pz(303)) / 2, g);

  return { group: g, leds, power, press, buttons, usb: V(px(7), usbY, usbZ) };
}

/* ---------- 0.96인치 OLED ---------- */
// 핀은 기판 뒤로 나오고 점퍼선 암 단자가 바로 꽂힙니다. 단자가 받침이 되어 화면이 앞으로 기울어집니다.
export const OLED_TILT = 0.7;
export function makeOled(screenTexture, x, z) {
  const g = new THREE.Group(), W = 27.3, D = 27.8, names = ['GND', 'VCC', 'SCL', 'SDA'], pinX = (i) => (i - 1.5) * PITCH;
  g.position.set(x, DESK_Y + 0.2 + D * Math.sin(OLED_TILT), z); g.rotation.x = OLED_TILT;
  // 모서리 구멍 네 개와 아래쪽 홈이 있는 기판
  const shape = new THREE.Shape([[-W / 2, -D], [-W / 2, 0], [W / 2, 0], [W / 2, -D], [8, -D], [8, -D + 1.6], [6.6, -D + 3], [-6.6, -D + 3], [-8, -D + 1.6], [-8, -D]].map(([a, b]) => new THREE.Vector2(a, b)));
  const holes = [-1, 1].flatMap((a) => [2.1, D - 2.1].map((b) => [a * (W / 2 - 2.1), b]));
  holes.forEach(([a, b]) => shape.holes.push(new THREE.Path().absarc(a, -b, 1.1, 0, Math.PI * 2, true)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
  mesh(geo, phys('#0f3a78', { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 0, 0, 0, g);
  const ring = new THREE.RingGeometry(1.1, 1.95, 32).rotateX(-Math.PI / 2);
  instances(ring, phys('#a4a6aa', { metalness: 0.9, roughness: 0.4 }), holes.map(([a, b]) => [a, 1.215, b]), g);
  mesh(new THREE.BoxGeometry(4 * PITCH, 2.5, 2.5), phys('#d8c43a', { roughness: 0.5 }), 0, -1.25, 1.7, g);
  instances(new THREE.BoxGeometry(0.62, 7, 0.62), steel, names.map((_, i) => [pinX(i), -1.6, 1.7]), g);
  instances(new THREE.SphereGeometry(0.85, 18, 12), steel, names.map((_, i) => [pinX(i), 1.3, 1.7]), g);
  const print = canvasTexture(W, D, 40, (c) => {
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '600 1.2px Menlo, monospace';
    names.forEach((n, i) => c.fillText(n, pinX(i) + W / 2, 4.15));
    c.strokeStyle = '#dfe6ee'; c.lineWidth = 0.14; c.strokeRect(0.25, 4.6, W - 0.5, 19.7);
  });
  decal(W, D, print, new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 1.22, D / 2, g);
  // 유리, 아래쪽 구동부, 뒤로 넘어가는 필름, 보호 필름의 초록 손잡이
  mesh(new RoundedBoxGeometry(26.4, 1.4, 19.2, 2, 0.12), phys('#030405', { roughness: 0.08, specularIntensity: 0.45, envMapIntensity: 0.6 }), 0, 1.9, 4.8 + 9.6, g);
  mesh(new THREE.BoxGeometry(13.4, 0.16, 3), phys('#0b0a0a', { roughness: 0.9, specularIntensity: 0.15 }), 0, 2.66, 22.3, g);
  mesh(new THREE.BoxGeometry(11.6, 0.3, 3.4), phys('#0f0c09', { roughness: 0.9, specularIntensity: 0.15 }), 0, 1.9, 25.2, g);
  for (const e of [-1, 1]) mesh(new THREE.BoxGeometry(0.7, 0.25, 3), phys('#c08a24', { metalness: 0.6, roughness: 0.35 }), e * 6.2, 1.85, 24.9, g);
  mesh(new THREE.BoxGeometry(4.6, 0.12, 5.4), phys('#0c6b58', { roughness: 0.35, clearcoat: 0.6 }), W / 2 + 1.6, 2.68, 7.9, g);
  const lit = new THREE.Mesh(new THREE.PlaneGeometry(21.74, 10.86), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), map: screenTexture, blending: THREE.AdditiveBlending, transparent: true, toneMapped: false }));
  lit.rotation.x = -Math.PI / 2; lit.position.set(0, 2.65, 12.4); g.add(lit);
  g.updateMatrixWorld(true);
  const world = (a, b, c) => g.localToWorld(V(a, b, c)), back = V(0, -1, 0).transformDirection(g.matrixWorld);
  return { group: g, center: world(0, 2, 13), normal: back.clone().negate(), sockets: names.map((_, i) => ({ at: world(pinX(i), -2.5, 1.7), dir: back })) };
}

/* ---------- 점퍼선 (수 단자와 암 단자) ---------- */
const housing = new RoundedBoxGeometry(2.45, 14, 2.45, 2, 0.18), pinGeo = new THREE.BoxGeometry(0.6, 6, 0.6);
const windowGeo = new THREE.BoxGeometry(1.1, 3, 0.1), windowMat = phys('#9c9ea1', { metalness: 1, roughness: 0.4 });
const UP = V(0, 1, 0), cover = (color) => phys(color, { roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.4 });

function plug(parent, male) {
  const e = new THREE.Group(); parent.add(e);
  mesh(housing, blackPlastic, 0, 7.1, 0, e); mesh(windowGeo, windowMat, 0, 5, 1.22, e);
  if (male) mesh(pinGeo, steel, 0, -2.6, 0, e);
  return e;
}

export function makeWire(w, i, socket) {
  const g = new THREE.Group(); g.userData.wire = w.id;
  const a = plug(g, true), b = plug(g, false), tube = mesh(new THREE.BufferGeometry(), cover(w.color), 0, 0, 0, g);
  const A = V(colX(w.board), 0, rowZ.j); a.position.copy(A); b.quaternion.setFromUnitVectors(UP, socket.dir);
  const lane = (i - 1.5) * 1.62; // 네 가닥이 띠처럼 나란히 갑니다
  // t = 1 꽂힘, 0 화면 쪽 단자가 뒤로 빠짐
  const set = (t) => {
    const B = socket.at.clone().addScaledVector(socket.dir, 13 * (1 - t)).add(V(0, 5 * (1 - t), 0)); b.position.copy(B);
    const end = B.clone().addScaledVector(socket.dir, 13), L = B.x - A.x, low = DESK_Y + 0.9;
    const curve = new THREE.CatmullRomCurve3([
      A.clone().setY(13), V(A.x, 20, A.z - 0.5), V(A.x + 14 + lane, 43, -22 + lane), V(A.x + L * 0.34, 57, -31 + lane), V(A.x + L * 0.62, 38, -40 + lane),
      V(A.x + L * 0.83, 12, -47 + lane), V(end.x - 9, low + 1.2, end.z - 17 + lane), V(end.x - 1.5, low + 0.4 + 5 * (1 - t), end.z - 8), end.clone().addScaledVector(socket.dir, 2.4).setY(Math.max(end.y - 1.2, low)), end,
    ], false, 'centripetal');
    tube.geometry.dispose(); tube.geometry = new THREE.TubeGeometry(curve, 150, 0.76, 14);
  };
  set(1);
  return { group: g, set };
}

// 남은 여섯 가닥은 떼지 않은 띠 그대로입니다
export function makeSpareWires() {
  const g = new THREE.Group(), y = DESK_Y + 0.8;
  SPARE.forEach((color, i) => {
    const k = i - 2.5, p = k * 1.56, fan = k * 2.7;
    const pts = [V(-66, y + 0.45, 56 + fan), V(-58, y + 0.2, 55.5 + fan * 0.8), V(-42, y, 54 + p), V(-14, y + 0.4, 48 + p), V(18, y, 52 + p), V(46, y + 0.3, 61 + p), V(66, y + 0.2, 60 + fan * 0.8), V(74, y + 0.45, 59.5 + fan)];
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 160, 0.76, 14), cover(color), 0, 0, 0, g);
    [[pts[0], -1, true], [pts[7], 1, false]].forEach(([at, side, male]) => { const e = plug(g, male); e.position.copy(at).add(V(side * 13, 0, 0)); e.rotation.z = (side * Math.PI) / 2; });
  });
  return g;
}

/* ---------- 흰색 USB-C 케이블: 보드에서 Mac Studio 앞 단자까지 ---------- */
export function makeCable(usb, port) {
  const g = new THREE.Group(), white = phys('#ecebe8', { roughness: 0.42, clearcoat: 0.15 });
  const head = (parent) => {
    const e = new THREE.Group(); parent.add(e);
    mesh(new RoundedBoxGeometry(7, 2.4, 8.2, 4, 1.1), steel, 2.6, 0, 0, e); mesh(new RoundedBoxGeometry(19, 6, 11.6, 4, 1.5), white, -10.4, 0, 0, e);
    for (let i = 0; i < 6; i++) mesh(new THREE.CylinderGeometry(2.5 - i * 0.14, 2.5 - i * 0.14, 1.2, 20), white, -20.8 - i * 1.8, 0, 0, e).rotation.z = Math.PI / 2;
    return e;
  };
  const a = head(g), b = head(g), tube = mesh(new THREE.BufferGeometry(), white, 0, 0, 0, g), y = DESK_Y + 1.6;
  b.position.copy(port); b.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
  const set = (t) => {
    const s = usb.clone().add(V(-26 * (1 - t), 0, 0)); a.position.copy(s);
    const path = [s.clone().add(V(-19, 0, 0)), s.clone().add(V(-34, -0.4, 0)), V(usb.x - 78, y + 1.5, -6), V(usb.x - 108, y, -38), V(usb.x - 80, y, -84), V(usb.x + 20, y, -104), V(120, y, -98), V(port.x - 14, y, port.z + 66), V(port.x, port.y - 8, port.z + 44), port.clone().add(V(0, -0.5, 30)), port.clone().add(V(0, 0, 19))];
    tube.geometry.dispose(); tube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path, false, 'centripetal'), 260, 1.6, 16);
  };
  set(1);
  return { group: g, set };
}

/* ---------- Studio Display와 Mac Studio ---------- */
// 치수는 Apple 사양과 Apple 공식 3D 모델에서 잰 값이고, 형상은 직접 만들었습니다.
export const DISPLAY = { width: 622.6, height: 362.8, depth: 19.5, screenW: 596.7, screenH: 335.6, centerY: 297.6 };
const alu = phys('#e6e7e9', { metalness: 0.82, roughness: 0.42, envMapIntensity: 1.9 }), hole = phys('#08090a', { roughness: 0.6 });
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const slab = (w, h, r, depth, bevel, cut) => {
  const s = roundedRect(w - bevel * 2, h - bevel * 2, Math.max(r - bevel, 0.1)); if (cut) s.holes.push(cut);
  return new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 24 }).translate(0, 0, bevel);
};
// Apple 기기의 시스템 글꼴에만 있는 로고 글자입니다. 다른 기기에서는 비워 둡니다
const logo = (size, color) => (/Mac|iPhone|iPad/.test(navigator.platform) ? canvasTexture(size, size, 6, (c) => { c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${size * 0.86}px -apple-system, BlinkMacSystemFont, sans-serif`; c.fillText('\uF8FF', size / 2, size / 2); }) : null);

export function makeDisplay() {
  const g = new THREE.Group(), { width: W, height: H, depth: D, centerY: Y } = DISPLAY;
  mesh(slab(W, H, 7, D - 1, 0.8), alu, 0, Y, -D, g);
  const glass = mesh(slab(W, H, 7, 1, 0.3), phys('#050506', { roughness: 0.14, specularIntensity: 0.45, envMapIntensity: 0.55 }), 0, Y, -1, g); glass.castShadow = false;
  mesh(new THREE.CircleGeometry(1.4, 24), phys('#10131c', { roughness: 0.1 }), 0, Y + 175.6, 0.06, g);
  const screen = new THREE.Object3D(); screen.position.set(0, Y, 0.3); g.add(screen);
  // 받침: 152 x 169 x 6 밑판, 케이블 구멍이 난 다리, 경첩
  mesh(slab(152, 168.6, 4, 6, 0.8).rotateX(-Math.PI / 2), alu, 0, 0.6, -27.4, g);
  const oval = new THREE.Path(); oval.absarc(0, 44, 17.5, 0, Math.PI, false); oval.absarc(0, 24, 17.5, Math.PI, Math.PI * 2, false); oval.closePath();
  const leg = mesh(slab(152, 208, 3, 5.6, 0.6, oval).translate(0, 104, 0), alu, 0, 5, -91, g); leg.rotation.x = 0.268;
  mesh(new THREE.CylinderGeometry(8, 8, 152, 40).rotateZ(Math.PI / 2), alu, 0, 206.8, -31, g);
  mesh(new THREE.BoxGeometry(146, 14, 12), alu, 0, 206.8, -23, g);
  const mark = logo(100, '#1c1d1f'); if (mark) { const m = mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ map: mark, transparent: true, metalness: 0.8, roughness: 0.25 }), 0, Y + 50, -D - 0.1, g); m.rotation.y = Math.PI; m.castShadow = false; }
  for (let i = 0; i < 4; i++) mesh(new RoundedBoxGeometry(2.6, 8.8, 0.4, 3, 0.19), hole, 180 + i * 10, Y - 153.6, -D - 0.02, g);
  return { group: g, screen };
}

function dots(w, h, pitch, r, color) {
  return canvasTexture(w, h, 8, (c) => { c.fillStyle = color; for (let j = 0, y = pitch / 2; y < h; y += pitch * 0.866, j++) for (let x = (j % 2 ? pitch : pitch / 2); x < w; x += pitch) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } });
}
export function makeMacStudio() {
  const g = new THREE.Group(), S = 196.4;
  mesh(slab(S, S, 38, 86.4, 1.6).rotateX(-Math.PI / 2), alu, 0, 8.5, 0, g);
  const vent = dots(280, 8, 2.6, 0.8, '#0a0a0b'); vent.wrapS = THREE.RepeatWrapping; vent.repeat.set(2, 1);
  mesh(new THREE.CylinderGeometry(89.3, 86, 8, 96, 1, true), alu, 0, 4.5, 0, g);
  mesh(new THREE.CylinderGeometry(89.45, 86.15, 8, 96, 1, true), new THREE.MeshStandardMaterial({ map: vent, transparent: true, roughness: 0.8 }), 0, 4.5, 0, g).castShadow = false;
  mesh(new THREE.CylinderGeometry(76.5, 76.5, 0.7, 64), hole, 0, 0.35, 0, g);
  const pill = (w, h, x, y, z, m = hole) => mesh(new RoundedBoxGeometry(w, h, 0.4, 4, 0.19), m, x, y, z, g);
  // 앞: USB-C 두 개, SD 카드, 상태 표시등
  const F = S / 2 + 0.02;
  for (const x of [-65, -50.5]) mesh(new THREE.ShapeGeometry(roundedRect(2.7, 8.9, 1.34)), hole, x, 24.2, F, g);
  mesh(new THREE.ShapeGeometry(roundedRect(27.4, 2.3, 1.1)), hole, -24, 25, F, g);
  mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 70, 24.2, F, g).castShadow = false;
  // 뒤: 통풍구와 단자
  const grille = mesh(new THREE.PlaneGeometry(170, 49), new THREE.MeshStandardMaterial({ map: dots(170, 49, 2.6, 0.85, '#4b4d50'), transparent: true, roughness: 0.8 }), 0, 66, -F, g); grille.rotation.y = Math.PI; grille.castShadow = false;
  for (const x of [67, 57.2, 47.6, 38.2]) pill(2.7, 8.9, x, 24.2, -F); pill(14, 13.4, 24, 24.2, -F); pill(21, 16, 0, 24.2, -F);
  for (const x of [-20.6, -33]) pill(6.6, 14.4, x, 24.2, -F); pill(15.6, 6, -49.8, 24.2, -F); pill(4, 4, -66, 24.2, -F);
  const mark = logo(66, '#6d6f72'); if (mark) decal(66, 66, mark, new THREE.MeshStandardMaterial({ transparent: true, metalness: 0.9, roughness: 0.2 }), 0, 94.98, 0, g);
  return { group: g, port: V(-50.5, 24.2, F) };
}

/* 물건이 책상에 닿는 자리의 그늘. 매 프레임 계산하지 않고 한 번 그려 둡니다 */
export function makeContactShade(w, d, blur, strength, x = 0, z = 0) {
  const W = w + blur * 4, D = d + blur * 4;
  const t = canvasTexture(W, D, 2, (c) => { c.filter = `blur(${blur * 2}px)`; c.fillStyle = `rgba(0,0,0,${strength})`; c.fillRect(blur * 2, blur * 2, w, d); });
  const m = decal(W, D, t, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), x, DESK_Y + 0.05, z);
  m.receiveShadow = false; m.renderOrder = 1;
  return m;
}
