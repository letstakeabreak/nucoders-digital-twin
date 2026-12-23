// Studio Display에 띄운 맥 화면입니다. 메뉴 막대, 창, 버튼은 Figma의 macOS 26 키트에서 읽은 값을 따릅니다.
import { useEffect, useMemo, useRef, useState } from 'react';
import { EXAMPLES } from './sketch/examples.js';
import { actions } from './twin.js';

const NUCODE_AI = 'https://ai.nu-coders.com';
const ASKS = ['이 코드가 하는 일을 쉬운 말로 설명해줘', '화면에 눈이 천천히 내리게 고쳐줘', '버튼 2를 누르면 LED 2가 켜지게 고쳐줘'];
const TOKENS = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(#\w+)|\b(void|int|long|short|float|double|bool|char|byte|String|const|static|unsigned|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|if|else|for|while|do|switch|case|default|break|continue|return|true|false|HIGH|LOW)\b|\b(\d[\w.]*)\b|\b(setup|loop|Serial|Wire|oled|Adafruit_SSD1306|pinMode|digitalWrite|digitalRead|delay|millis|random)\b/g;
const KINDS = [, 'comment', 'string', 'directive', 'keyword', 'number', 'name'];

function highlight(source) {
  const out = []; let at = 0;
  for (const m of source.matchAll(TOKENS)) {
    if (m.index > at) out.push(source.slice(at, m.index));
    const kind = m.findIndex((g, i) => i && g !== undefined);
    out.push(<span key={m.index} className={KINDS[kind]}>{m[0]}</span>); at = m.index + m[0].length;
  }
  out.push(source.slice(at)); return out;
}

function Window({ title, className, bar, children }) {
  return (
    <section className={`window ${className}`} aria-label={title}>
      <header><span className="lights" aria-hidden><i /><i /><i /></span><h3>{title}</h3>{bar}</header>
      {children}
    </section>
  );
}

function Ask({ source }) {
  const [ask, setAsk] = useState(ASKS[1]), [note, setNote] = useState('');
  const open = async () => {
    const text = `${ask}\n\n보드: NUCODE NU40-DK, 화면: SSD1306 128x64 I2C 0x3C, 버튼: PIN_BUTTON1부터 4, 눌리면 LOW, LED: PIN_LED1부터 4, LOW일 때 켜짐\n\n${source}`;
    try { await navigator.clipboard.writeText(text); setNote('질문과 코드를 복사했습니다. 새 창에서 붙여 넣어 주세요.'); } catch { setNote('복사하지 못했습니다. 질문과 코드를 직접 복사해 주세요.'); }
    window.open(NUCODE_AI, '_blank', 'noopener');
  };
  return (
    <div className="ask">
      <h4>질문</h4>
      <textarea value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="Nucode AI에게 보낼 질문" rows={4} />
      <ul>{ASKS.map((a) => <li key={a}><button onClick={() => setAsk(a)}>{a}</button></li>)}</ul>
      <h4>함께 보낼 코드</h4>
      <pre>{source}</pre>
      <p role="status">{note || '질문과 코드를 복사하고 Nucode AI를 새 창으로 엽니다. 로그인과 답변은 새 창에서 이루어집니다.'}</p>
      <button className="push primary" onClick={open} disabled={!ask.trim()}>복사하고 Nucode AI 열기</button>
    </div>
  );
}

function Editor({ source, errorLine }) {
  const area = useRef(null), back = useRef(null), gutter = useRef(null);
  const colored = useMemo(() => highlight(source), [source]), lines = source.split('\n').length;
  const scroll = () => { const a = area.current; back.current.scrollTop = gutter.current.scrollTop = a.scrollTop; back.current.scrollLeft = a.scrollLeft; };
  useEffect(() => { if (errorLine) { area.current.scrollTop = Math.max((errorLine - 6) * 20, 0); scroll(); } }, [errorLine]);
  const key = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); actions.upload(); return; }
    // Escape 다음의 Tab은 편집기를 벗어납니다
    if (e.key === 'Escape') { e.currentTarget.dataset.leave = '1'; return; }
    if (e.key === 'Tab' && !e.shiftKey && !e.currentTarget.dataset.leave) { e.preventDefault(); const a = e.currentTarget; a.setRangeText('  ', a.selectionStart, a.selectionEnd, 'end'); actions.edit(a.value); }
    delete e.currentTarget.dataset.leave;
  };
  return (
    <div className="editor">
      <div ref={gutter} className="gutter" aria-hidden>{Array.from({ length: lines }, (_, i) => <span key={i} className={i + 1 === errorLine ? 'bad' : ''}>{i + 1}</span>)}</div>
      <div className="code">
        <pre ref={back} aria-hidden>{colored}{'\n'}</pre>
        <textarea ref={area} value={source} onChange={(e) => actions.edit(e.target.value)} onScroll={scroll} onKeyDown={key} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" wrap="off" aria-label="Arduino 코드" />
      </div>
    </div>
  );
}

function Terminal({ log }) {
  const [line, setLine] = useState(''), history = useRef([]), at = useRef(0), end = useRef(null);
  useEffect(() => { const box = end.current; box.scrollTop = box.scrollHeight; }, [log]);
  const key = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') { if (line.trim()) history.current.push(line); at.current = history.current.length; actions.command(line); setLine(''); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); at.current = Math.min(Math.max(at.current + (e.key === 'ArrowUp' ? -1 : 1), 0), history.current.length); setLine(history.current[at.current] ?? ''); }
  };
  return (
    <div className="terminal" ref={end}>
      <div role="log" aria-label="실행 기록">{log.map((l, i) => <p key={i} className={l.kind}>{l.kind === 'command' ? `mac % ${l.text}` : l.text || '\u00a0'}</p>)}</div>
      <label>mac %<input value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={key} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" aria-label="터미널 명령" /></label>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10000); return () => clearInterval(t); }, []);
  return <time>{now.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' })}</time>;
}

const APPLE = /Mac|iPhone|iPad/.test(navigator.platform);
const MENUS = { 'Nucode AI': ['파일', '편집', '보기', '윈도우', '도움말'], 'Arduino IDE': ['파일', '편집', '스케치', '도구', '도움말'], Terminal: ['셸', '편집', '보기', '윈도우', '도움말'] };
const Status = () => (
  <span className="status">
    <svg viewBox="0 0 20 14" width="19"><path d="M1.5 5a12 12 0 0 1 17 0M4.4 8a8 8 0 0 1 11.2 0M7.3 10.9a4 4 0 0 1 5.4 0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>
    <svg viewBox="0 0 16 16" width="15"><circle cx="6.8" cy="6.8" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="m10.4 10.4 4 4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>
    <svg viewBox="0 0 18 16" width="17"><rect x="1" y="1.4" width="16" height="5.6" rx="2.8" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="13.6" cy="4.2" r="1.7" fill="currentColor" /><rect x="1" y="9" width="16" height="5.6" rx="2.8" fill="currentColor" /></svg>
  </span>
);
const ICONS = {
  'Nucode AI': <><rect width="64" height="64" rx="15" fill="#137a47" /><path d="M20 24c0-4 3-7 7-7h10c4 0 7 3 7 7v9c0 4-3 7-7 7h-6l-8 7v-7.600c-2-1.200-3-3.400-3-6.400z" fill="#fff" /><circle cx="28" cy="28.500" r="2.600" fill="#137a47" /><circle cx="36" cy="28.500" r="2.600" fill="#137a47" /></>,
  'Arduino IDE': <><rect width="64" height="64" rx="15" fill="#00878f" /><path d="M32 32c-4-6-8-9-12-9a9 9 0 0 0 0 18c4 0 8-3 12-9s8-9 12-9a9 9 0 0 1 0 18c-4 0-8-3-12-9z" fill="none" stroke="#fff" strokeWidth="4.500" /><path d="M16.500 32h7M40.500 32h7M44 28.500v7" stroke="#fff" strokeWidth="2.800" /></>,
  Terminal: <><rect width="64" height="64" rx="15" fill="#d5d7da" /><rect x="4" y="4" width="56" height="56" rx="12" fill="#17181a" /><path d="m15 22 9 7-9 7M28 38h12" fill="none" stroke="#fff" strokeWidth="3.600" strokeLinecap="round" strokeLinejoin="round" /></>,
};

export function Desktop({ state, focused, onFocus }) {
  const [active, setActive] = useState('Arduino IDE'), root = useRef(null);
  const activate = (name) => root.current.querySelector(`[aria-label="${name}"] :is(textarea, input)`)?.focus();
  return (
    <>
      <div ref={root} className="desktop" inert={!focused} onFocus={(e) => { const w = e.target.closest('section')?.getAttribute('aria-label'); if (w) setActive(w); }}>
        <div className="menubar" aria-hidden>{APPLE && <span className="apple">{'\uF8FF'}</span>}<b>{active}</b>{MENUS[active].map((m) => <span key={m}>{m}</span>)}<Status /><Clock /></div>
        <Window title="Nucode AI" className="left"><Ask source={state.source} /></Window>
        <Window title="Arduino IDE" className="right-top" bar={(
          <div className="tools">
            <span>예제</span>{EXAMPLES.map((e) => <button key={e.name} className="push" onClick={() => actions.edit(e.code)}>{e.name}</button>)}
            <button className="push" onClick={actions.verify}>확인</button><button className="push primary" onClick={actions.upload}>업로드</button>
          </div>
        )}><Editor source={state.source} errorLine={state.errorLine} /></Window>
        <Window title="Terminal" className="right-bottom"><Terminal log={state.log} /></Window>
        <nav className="dock" aria-label="Dock">{Object.entries(ICONS).map(([name, icon]) => <button key={name} aria-label={`${name} 열기`} onClick={() => activate(name)}><svg viewBox="0 0 64 64" width="50">{icon}</svg></button>)}</nav>
      </div>
      {!focused && <button className="cover" onClick={onFocus} aria-label="맥 화면 가까이 보기" />}
    </>
  );
}
