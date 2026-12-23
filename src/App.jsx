import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { GlassButtonGroup, GlassButtonGroupItem, GlassCard, GlassTabs } from '@/components/liquid-glass';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { Desktop } from './Desktop.jsx';
import { createScene } from './scene.js';
import { appleLocal } from './apple.js';
import { actions, getState, statusText, subscribe } from './twin.js';
import { WIRES } from './wires.js';

const VIEWS = [['all', '전체'], ['board', '보드'], ['wires', '배선'], ['oled', '화면'], ['mac', '맥']].map(([value, label]) => ({ value, label }));
const CODES = [['santa', '산타'], ['tree', '트리'], ['hello', '글씨'], ['sketch', '내 코드']].map(([value, label]) => ({ value, label }));
const typing = (e) => e.target.closest?.('input, textarea');

export function App() {
  const s = useSyncExternalStore(subscribe, getState);
  const canvas = useRef(null), layer = useRef(null), tip = useRef(null), panel = useRef(null), scene = useRef(null);
  const [screen] = useState(() => Object.assign(document.createElement('div'), { className: 'mac-screen' }));
  const [view, setView] = useState('all'), [status, setStatus] = useState('loading'), [local, setLocal] = useState(null);
  useEffect(() => { appleLocal.then(setLocal); }, []);

  useEffect(() => {
    let gone = false;
    const inset = (name) => { if (name === 'mac') return { x: 0, y: 72 }; const r = panel.current.getBoundingClientRect(); return innerWidth < 768 ? { x: 0, y: innerHeight - r.top } : { x: r.right, y: 72 }; };
    createScene(canvas.current, { screen, layer: layer.current, tip: tip.current, inset, onView: setView }).then((made) => {
      if (gone) { made.dispose(); return; }
      scene.current = made; setStatus('ready'); actions.load('santa');
    }).catch((e) => { console.error(e); setStatus(window.WebGL2RenderingContext ? '부품을 불러오지 못했습니다. 새로고침해 주세요.' : '이 브라우저는 3D 화면을 지원하지 않습니다.'); });
    const key = (e) => { if (e.key >= '1' && e.key <= '4' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e)) scene.current?.press(+e.key - 1); };
    addEventListener('keydown', key);
    return () => { gone = true; removeEventListener('keydown', key); scene.current?.dispose(); };
  }, [screen]);

  // 누르고 있는 동안 버튼이 눌린 상태로 있습니다
  const hold = (i) => ({ onPointerDown: () => actions.press(i), onPointerUp: () => actions.release(i), onPointerLeave: () => actions.release(i), onClick: (e) => { if (e.detail === 0) scene.current?.press(i); } });
  const off = (i) => !s.usb || (i < 4 && s.code === 'hello');

  return (
    <main>
      <canvas ref={canvas} id="view" tabIndex={0} aria-label="키트 3D 모형. 끌어서 돌리고 휠로 확대합니다. 숫자 1부터 4는 보드 버튼입니다." />
      {/* 유리는 3D로 돌려 둔 HTML의 자리를 알 수 없으므로 건너뜁니다 */}
      <div ref={layer} id="layer" data-glass-skip="" />
      {createPortal(<Desktop state={s} local={local} focused={view === 'mac'} onFocus={() => scene.current?.go('mac')} />, screen)}
      <p ref={tip} id="tip" hidden />

      <div ref={panel} id="panel" className={view === 'mac' ? 'away' : ''} inert={view === 'mac'}>
        <GlassCard live tint={0.66} blur={9} className="card">
          <div className="panel-title">
            <h1>NU40-DK 디지털 트윈</h1>
            <a href="https://github.com/letstakeabreak/nucoders-digital-twin" target="_blank" rel="noopener noreferrer" aria-label="GitHub에서 소스 코드 보기 (새 탭)">GitHub ↗</a>
          </div>
          <p role="status">{statusText(s)}</p>
          <div className="scroll">
          <div className="rows">
            <div className="row"><i className="usb" /><b>USB</b><span>보드 전원</span><Switch label="USB 연결" checked={s.usb} onChange={actions.toggleUsb} color="#30d158" size="sm" /></div>
            {WIRES.map((w) => (
              <div className="row" key={w.id}><i style={{ background: w.color }} /><b>{w.name}</b><span>{w.from}, {w.to}</span>
                <Switch label={`${w.name} 선 연결`} checked={s.wires[w.id]} onChange={() => actions.toggleWire(w.id)} color="#30d158" size="sm" /></div>
            ))}
          </div>
          <h2>보드에 올린 코드</h2>
          <GlassTabs aria-label="보드에 올린 코드" size="sm" className="w-full" options={CODES} value={s.code} onValueChange={actions.load} />
          <h2>보드 버튼</h2>
          <GlassButtonGroup aria-label="보드 버튼" size="sm" className="w-full bg-white/15 text-white">
            {['1', '2', '3', '4', 'RESET'].map((t, i) => <GlassButtonGroupItem key={t} className="flex-1" aria-label={i < 4 ? `버튼 ${t}` : t} disabled={off(i)} {...hold(i)}>{t}</GlassButtonGroupItem>)}
          </GlassButtonGroup>
          <h2>실제 보드</h2>
          <p>{s.canSerial ? s.serial.text : '보드 연결은 크롬이나 엣지에서 할 수 있습니다.'}</p>
          {s.canSerial && <button className="push" onClick={actions.toggleSerial}>{s.serial.on ? '연결 끊기' : '실제 보드 연결'}</button>}
          </div>
        </GlassCard>
      </div>

      <GlassCard live tint={0.66} blur={9} className={`views rounded-full ${view === 'mac' ? 'center' : ''}`}>
        <GlassTabs aria-label="보는 위치" size="md" className="bg-transparent dark:bg-transparent" options={VIEWS} value={view} onValueChange={(v) => scene.current?.go(v)} />
      </GlassCard>
      {status !== 'ready' && <p id="loading" role="status">{status === 'loading' ? '부품을 불러오는 중입니다.' : status}</p>}
    </main>
  );
}
