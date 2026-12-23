import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { DESK_Y, DISPLAY, colX, makeBreadboard, makeBoard, makeOled, makeWire, makeSpareWires, makeCable, makeDisplay, makeMacStudio, loadApple, makeContactShade } from './parts.js';
import { WIRES } from './wires.js';
import { appleLocal, applePath } from './apple.js';
import { actions, frame, getState, subscribe } from './twin.js';

export const SCREEN_PX = { width: 1600, height: 900 }; // Studio Display의 '더 큰 텍스트' 해상도
const BUTTONS = ['버튼 1, P0.11', '버튼 2, P0.12', '버튼 3, P0.24', '버튼 4, P0.25', 'RESET, P0.18'];

// ui: { screen: Studio Display에 띄울 요소, layer: CSS 3D 층, tip, inset(): 유리 패널이 가리는 폭과 높이, onView(name) }
export async function createScene(canvas, ui) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // 유리가 이 캔버스를 읽어 가므로 그린 그림을 남겨 둡니다
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;

  const tex = new THREE.TextureLoader();
  const [hdr, top, diff, rough, normal] = await Promise.all([
    new HDRLoader().loadAsync('/studio.hdr'), ...['nu40-top', 'desk_diff', 'desk_rough', 'desk_nor_gl'].map((n) => tex.loadAsync(`/${n}.jpg`)),
  ]);
  const scene = new THREE.Scene(), cssScene = new THREE.Scene();
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture; scene.environmentIntensity = 0.6;
  hdr.dispose(); pmrem.dispose();
  scene.background = new THREE.Color('#2a211b'); scene.fog = new THREE.Fog('#2a211b', 1500, 4600);
  top.colorSpace = diff.colorSpace = THREE.SRGBColorSpace; top.anisotropy = 16;

  const key = new THREE.DirectionalLight('#fff1de', 3.1);
  key.position.set(-230, 620, 430); key.target.position.set(60, 60, -90); key.castShadow = true; key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -430, right: 430, top: 340, bottom: -300, near: 100, far: 1500 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.15; key.shadow.radius = 4; scene.add(key, key.target);

  for (const t of [diff, rough, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 20); t.anisotropy = 16; }
  const desk = new THREE.Mesh(new THREE.PlaneGeometry(10400, 10400), new THREE.MeshPhysicalMaterial({ map: diff, roughnessMap: rough, normalMap: normal, specularIntensity: 0.35 }));
  desk.rotation.x = -Math.PI / 2; desk.position.y = DESK_Y; desk.receiveShadow = true; scene.add(desk);

  // OLED 화면: 픽셀 하나를 8x8로 그려 격자까지 보이게 합니다
  const pixels = document.createElement('canvas'); pixels.width = 1024; pixels.height = 512;
  const ctx = pixels.getContext('2d'), screenTex = new THREE.CanvasTexture(pixels);
  screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 16;
  const drawScreen = ({ lit, fb, invert }) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1024, 512);
    // 실물은 두 색 화면입니다. 위 16줄은 노랑, 아래 48줄은 파랑으로 고정되어 있습니다
    if (lit) for (let i = 0; i < 8192; i++) if (fb[i] ^ invert) { ctx.fillStyle = i < 2048 ? '#ffe83a' : '#4fe3ff'; ctx.fillRect((i % 128) * 8, (i >> 7) * 8, 7, 7); }
    screenTex.needsUpdate = true;
  };

  const board = makeBoard(top, (i) => { actions.press(i); setTimeout(() => actions.release(i), 140); });
  const oled = makeOled(screenTex, 118, 2), official = (await appleLocal) && (await loadApple(applePath)), display = official?.display ?? makeDisplay(), mac = official?.mac ?? makeMacStudio();
  display.group.position.set(38, DESK_Y, -206); mac.group.position.set(252, DESK_Y, -236);
  const cable = makeCable(board.usb, mac.port.clone().add(mac.group.position));
  const wires = Object.fromEntries(WIRES.map((w, i) => [w.id, { ...makeWire(w, i, oled.sockets[w.pin]), t: 1 }]));
  scene.add(makeBreadboard(), board.group, oled.group, cable.group, makeSpareWires(), display.group, mac.group, ...Object.values(wires).map((w) => w.group),
    makeContactShade(164, 54, 7, 0.75), makeContactShade(150, 166, 8, 0.75, 38, -233.4), makeContactShade(160, 160, 13, 0.85, 252, -236), makeContactShade(24, 16, 5, 0.6, 118, 10));
  scene.updateMatrixWorld(true);

  // 맥 화면은 실제 HTML입니다. 3D 모니터와 같은 자리에 겹쳐 글자를 바로 입력할 수 있습니다
  const css = new CSS3DRenderer({ element: ui.layer }), page = new CSS3DObject(ui.screen);
  display.screen.matrixWorld.decompose(page.position, page.quaternion, page.scale); page.scale.setScalar(DISPLAY.screenW / SCREEN_PX.width); cssScene.add(page);
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(page.quaternion), toCamera = new THREE.Vector3();

  /* 카메라 */
  const camera = new THREE.PerspectiveCamera(32, 1, 5, 9000), controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.18, rotateSpeed: 0.9, minDistance: 35, maxDistance: 3600, maxPolarAngle: Math.PI * 0.5 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), boardC = V(colX(16), 5, 0);
  const VIEWS = { // 바라볼 곳, 바라보는 방향, 담을 폭과 높이
    all: [V(42, 190, -110), V(-0.1, 0.36, 1), 760, 650], board: [boardC, V(-0.14, 0.78, 0.74), 96, 60], wires: [V(24, 14, -16), V(-0.42, 0.62, 1), 250, 110],
    oled: [oled.center.clone(), oled.normal.clone().add(V(0.05, 0, 0.12)), 46, 40], mac: [page.position.clone(), facing.clone(), 612, 350],
  };
  let fly = null, view = 'all', dirty = 3;
  const free = () => { const i = ui.inset(view), w = canvas.clientWidth, h = canvas.clientHeight; return { w, h, fw: Math.max(w - i.x, 100), fh: Math.max(h - i.y, 100), i }; };
  const place = (name) => {
    const [target, dir, width, height] = VIEWS[name], { w, h, fw, fh } = free(), tan = 2 * Math.tan(THREE.MathUtils.degToRad(16));
    const d = Math.min(Math.max((width * h) / (fw * tan), (height * h) / (fh * tan)), 3600);
    return { t: target.clone(), p: target.clone().add(dir.clone().setLength(d)) };
  };
  const shift = { x: 0, y: 0 };
  const frameTo = (x, y) => { Object.assign(shift, { x, y }); camera.setViewOffset(canvas.clientWidth, canvas.clientHeight, -x / 2, y / 2, canvas.clientWidth, canvas.clientHeight); };
  const go = (name, jump) => {
    view = name; ui.onView(name); dirty = 3; const to = { ...place(name), inset: free().i, inset0: { ...shift } };
    if (jump || still.matches) { camera.position.copy(to.p); controls.target.copy(to.t); frameTo(to.inset.x, to.inset.y); fly = null; } else fly = { ...to, from: camera.position.clone(), look: controls.target.clone(), at: performance.now() };
  };
  controls.addEventListener('start', () => { fly = null; if (view) { view = null; ui.onView(null); } });
  controls.addEventListener('change', () => { dirty = 3; });

  let ratio = Math.min(devicePixelRatio, 2), sized = false;
  const resize = () => {
    const { w, h, i } = free(); if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); css.setSize(w, h);
    camera.aspect = w / h; frameTo(i.x, i.y); dirty = 3; // 유리 패널을 뺀 자리의 가운데를 봅니다
    if (!sized || (view && !fly)) { go(view ?? 'all', true); sized = true; }
  };
  const observer = new ResizeObserver(resize); observer.observe(canvas); resize();

  /* 누르기와 이름표 */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), hot = [...board.buttons, ...Object.values(wires).map((w) => w.group)];
  const pick = (e) => {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(mouse, camera);
    let o = ray.intersectObjects(hot, true)[0]?.object;
    while (o && o.userData.press === undefined && !o.userData.wire) o = o.parent;
    return o?.userData;
  };
  let down = null, hover = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; ui.tip.hidden = true; });
  canvas.addEventListener('pointerup', (e) => {
    const click = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= 5; down = null;
    const d = click && pick(e); if (!d) return;
    if (d.wire) actions.toggleWire(d.wire); else { board.press(d.press); dirty = 20; }
  });
  canvas.addEventListener('pointermove', (e) => { if (!e.buttons && e.pointerType !== 'touch') hover = e; });
  canvas.addEventListener('pointerleave', () => { hover = null; ui.tip.hidden = true; });
  const showTip = (e) => { // 움직임마다가 아니라 한 프레임에 한 번만 찾습니다
    const d = pick(e), tip = ui.tip; tip.hidden = !d; canvas.style.cursor = d ? 'pointer' : ''; if (!d) return;
    const w = d.wire && WIRES.find((x) => x.id === d.wire);
    tip.textContent = w ? `${w.name} 선, 보드 ${w.from}, 화면 ${w.to}` : BUTTONS[d.press];
    tip.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px, ${Math.max(e.clientY - 40, 8)}px)`;
  };
  const unsubscribe = subscribe(() => { dirty = 3; });

  /* 반복. 바뀐 것이 있을 때만 그립니다 */
  let last = performance.now(), plugT = 1, lit = null, leds = '', slow = 0;
  renderer.shadowMap.needsUpdate = true;
  renderer.setAnimationLoop(() => {
    const now = performance.now(), gap = now - last, dt = Math.min(gap / 1000, 0.1), s = getState(); last = now;
    const ease = (v, to) => (still.matches || Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-dt * 16)));
    if (fly) {
      const k = Math.min((now - fly.at) / 480, 1), e = 1 - (1 - k) ** 3;
      camera.position.lerpVectors(fly.from, fly.p, e); controls.target.lerpVectors(fly.look, fly.t, e); frameTo(fly.inset0.x + (fly.inset.x - fly.inset0.x) * e, fly.inset0.y + (fly.inset.y - fly.inset0.y) * e); dirty = 3; if (k === 1) fly = null;
    }
    let moved = false;
    for (const id in wires) { const w = wires[id], t = ease(w.t, s.wires[id] ? 1 : 0); if (t !== w.t) { w.t = t; w.set(t); moved = true; } }
    const plug = ease(plugT, s.usb ? 1 : 0); if (plug !== plugT) { plugT = plug; cable.set(plug); moved = true; }
    if (moved) { renderer.shadowMap.needsUpdate = true; dirty = 3; }
    const f = frame(now), bits = `${f.leds.map(Number).join('')}${+s.usb}`;
    if (f.changed || f.lit !== lit) { drawScreen(f); lit = f.lit; dirty = Math.max(dirty, 1); }
    if (bits !== leds) { leds = bits; board.leds(f.leds); board.power(s.usb); dirty = Math.max(dirty, 1); }
    controls.update();
    if (hover) { showTip(hover); hover = null; }
    if (!dirty) return;
    // 기기가 따라오지 못하면 해상도를 한 단계 낮춥니다
    slow = dirty > 1 && gap > 21 && gap < 200 ? slow + 1 : Math.max(slow - 0.5, 0);
    if (slow > 24 && ratio > 1) { ratio = Math.max(ratio - 0.5, 1); slow = 0; resize(); }
    dirty--; renderer.render(scene, camera);
    page.visible = toCamera.copy(camera.position).sub(page.position).dot(facing) > 0; css.render(cssScene, camera);
  });
  return { go, press: (i) => { board.press(i); dirty = 20; }, resize, dispose() { renderer.setAnimationLoop(null); observer.disconnect(); unsubscribe(); controls.dispose(); renderer.dispose(); } };
}
