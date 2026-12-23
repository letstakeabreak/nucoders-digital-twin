// Arduino C++의 작은 부분집합을 자바스크립트로 옮깁니다. 정수 나눗셈과 형 크기는 보드와 같게 맞춥니다.
export class CompileError extends Error {
  constructor(line, message) { super(message); this.line = line; }
}

const KIND = {}; // 형 이름을 계산 방식으로 묶습니다
for (const t of ['int', 'long', 'short', 'int32_t', 'signed']) KIND[t] = 'int';
for (const t of ['uint32_t', 'size_t']) KIND[t] = 'u32';
Object.assign(KIND, { unsigned: 'u32', int16_t: 'i16', uint16_t: 'u16', word: 'u16', int8_t: 'i8', uint8_t: 'u8', byte: 'u8', char: 'char', bool: 'bool', boolean: 'bool', float: 'float', double: 'float', String: 'str', void: 'void' });
const QUALIFIERS = new Set(['const', 'static', 'volatile', 'constexpr', 'inline', 'PROGMEM']);
const isFloat = (t) => t === 'float', isText = (t) => t === 'str' || t === 'cstr';
const convert = (t, js) => ({ int: `((${js})|0)`, u32: `((${js})>>>0)`, i16: `((${js})<<16>>16)`, u16: `((${js})&65535)`, i8: `((${js})<<24>>24)`, u8: `((${js})&255)`, char: `((${js})<<24>>24)`, bool: `((${js})?1:0)`, float: `Math.fround(${js})`, str: `$.str(${js})` }[t] ?? js);

// 글자와 소수는 String으로 바뀔 때 Arduino처럼 보이게 합니다
const cast = (t, e) => (t === 'str' && e.t === 'char' ? `$.chr(${e.js})` : t === 'str' && e.t === 'float' ? `$.fixed(${e.js})` : convert(t, e.js));

// 보드 라이브러리: 이름 → 결과 형
const BUILTINS = { pinMode: 'void', digitalWrite: 'void', digitalRead: 'int', analogRead: 'int', analogWrite: 'void', delay: 'void', delayMicroseconds: 'void', millis: 'u32', micros: 'u32', random: 'int', randomSeed: 'void', sin: 'float', cos: 'float', tan: 'float', atan2: 'float', sqrt: 'float', pow: 'float', floor: 'float', ceil: 'float', round: 'int', map: 'int', strlen: 'int', ledOn: 'void', ledOff: 'void', F: 'cstr' };
const GENERIC = new Set(['abs', 'min', 'max', 'constrain']);
const CONSTANTS = { HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3, PIN_LED1: 13, PIN_LED2: 14, PIN_LED3: 15, PIN_LED4: 16, LED_BUILTIN: 13, LED_STATE_ON: 1, PIN_BUTTON1: 11, PIN_BUTTON2: 12, PIN_BUTTON3: 24, PIN_BUTTON4: 25, SSD1306_SWITCHCAPVCC: 2, SSD1306_EXTERNALVCC: 1, SSD1306_WHITE: 1, SSD1306_BLACK: 0, SSD1306_INVERSE: 2, WHITE: 1, BLACK: 0, INVERSE: 2, DEC: 10, HEX: 16, BIN: 2, OCT: 8, true: 1, false: 0 };
const OBJECTS = { Serial: 'serial', Wire: 'wire' };
const METHODS = {
  serial: { begin: 'void', print: 'void', println: 'void', available: 'int', read: 'int', flush: 'void', setTimeout: 'void' },
  wire: { begin: 'void', setClock: 'void', setPins: 'void' },
  display: Object.fromEntries('clearDisplay display setCursor setTextSize setTextColor setTextWrap setRotation print println drawPixel drawLine drawFastHLine drawFastVLine drawRect fillRect drawRoundRect fillRoundRect drawCircle fillCircle drawTriangle fillTriangle drawBitmap fillScreen invertDisplay dim'.split(' ').map((n) => [n, 'void']).concat([['begin', 'bool'], ['width', 'int'], ['height', 'int'], ['getCursorX', 'int'], ['getCursorY', 'int']])),
  str: { length: 'int', charAt: 'char', substring: 'str', indexOf: 'int', toInt: 'int' },
};

// 자바스크립트가 원래 가진 이름(constructor 등)이 표에서 찾아지지 않게 합니다
for (const t of [KIND, BUILTINS, CONSTANTS, OBJECTS, METHODS, ...Object.values(METHODS)]) Object.setPrototypeOf(t, null);

function lex(source) {
  const tokens = [], defines = new Map();
  const src = source.replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*/g, (m) => (m[0] === '/' ? m.replace(/[^\n]/g, ' ') : m));
  const re = /(\s+)|(\d+\.\d*f?|\.\d+f?|\d+f\b|0[xX][\da-fA-F]+|0[bB][01]+|\d+)([uUlL]*)|([A-Za-z_]\w*)|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])+)'|(<<=|>>=|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||->|::|[-+*/%&|^]=|[-+*/%=<>!~&|^?:;,.(){}[\]])/y;
  const read = (text, line, out) => {
    re.lastIndex = 0;
    while (re.lastIndex < text.length) {
      const at = re.lastIndex, m = re.exec(text);
      if (!m) throw new CompileError(line, `읽을 수 없는 글자입니다: ${text[at]}`);
      if (m[2]) { const f = /^(?!0[xX]).*(\.|f$)/.test(m[2]); out.push({ k: 'num', v: f ? parseFloat(m[2]) : Number(m[2]), t: f ? 'float' : /u/i.test(m[3]) || Number(m[2]) > 2147483647 ? 'u32' : 'int', line }); }
      else if (m[4]) { if (defines.has(m[4])) out.push(...defines.get(m[4]).map((x) => ({ ...x, line }))); else out.push({ k: 'id', v: m[4], line }); }
      else if (m[5] !== undefined) out.push({ k: 'str', v: unescape(m[5]), line });
      else if (m[6] !== undefined) out.push({ k: 'num', v: unescape(m[6]).charCodeAt(0), t: 'char', line });
      else if (m[7]) out.push({ k: 'op', v: m[7], line });
    }
  };
  const branches = []; // #ifdef 안에서 지금 읽는 쪽인지
  src.split('\n').forEach((text, i) => {
    const line = i + 1, directive = text.match(/^\s*#\s*(\w+)\s*(.*)$/), word = directive?.[1];
    if (word === 'ifdef' || word === 'ifndef') { branches.push(defines.has(directive[2].trim()) === (word === 'ifdef')); return; }
    if (word === 'else' || word === 'endif') { if (!branches.length) throw new CompileError(line, `짝이 없는 #${word}입니다.`); const open = branches.pop(); if (word === 'else') branches.push(!open); return; }
    if (branches.includes(false)) return;
    if (!directive) return read(text, line, tokens);
    if (directive[1] === 'include' || directive[1] === 'pragma') return;
    const d = directive[1] === 'define' && directive[2].match(/^(\w+)(\(?)\s*(.*)$/);
    if (!d || d[2]) throw new CompileError(line, '여기서는 값을 정하는 #define만 쓸 수 있습니다.');
    const body = []; read(d[3], line, body);
    defines.set(d[1], body.length > 1 ? [{ k: 'op', v: '(' }, ...body, { k: 'op', v: ')' }] : body);
  });
  if (branches.length) throw new CompileError(src.split('\n').length, '#endif가 부족합니다.');
  tokens.push({ k: 'end', v: '파일 끝', line: src.split('\n').length });
  return tokens;
}
const unescape = (s) => s.replace(/\\(x[\da-fA-F]{2}|.)/g, (_, c) => (c[0] === 'x' && c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: '\n', t: '\t', r: '\r', 0: '\0' }[c] ?? c)));

const BINARY = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

export function compile(source) {
  const tk = lex(source);
  let p = 0, unique = 0;
  const scopes = [new Map()], functions = new Map(), statics = [];
  const peek = (o = 0) => tk[Math.min(p + o, tk.length - 1)], next = () => tk[p++];
  const is = (v, o = 0) => { const t = peek(o); return (t.k === 'op' || t.k === 'id') && t.v === v; };
  const fail = (message, line = peek().line) => { throw new CompileError(line, message); };
  const eat = (v) => (is(v) ? next() : fail(`'${v}'가 필요합니다. '${peek().v}' 앞을 확인해 주세요.`, v === ';' && p ? tk[p - 1].line : peek().line));
  const name = () => (peek().k === 'id' ? next() : fail(`이름이 필요한 자리에 '${peek().v}'가 있습니다.`));
  const lookup = (id) => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(id)) return scopes[i].get(id); return null; };
  const declare = (id, type, line, dims = 0) => {
    const scope = scopes.at(-1); if (scope.has(id)) fail(`'${id}'를 두 번 만들었습니다.`, line);
    const v = { js: `${id}$${unique++}`, type, dims }; scope.set(id, v); return v;
  };

  const startsType = (o = 0) => { let i = o; while (QUALIFIERS.has(peek(i).v)) i++; return peek(i).k === 'id' && (peek(i).v in KIND || peek(i).v === 'Adafruit_SSD1306'); };
  function typeName() {
    let isStatic = false, word = null, unsigned = false;
    for (;;) {
      const t = peek();
      if (QUALIFIERS.has(t.v)) { isStatic ||= t.v === 'static'; next(); }
      else if (t.k === 'id' && t.v in KIND && (!word || ['int', 'long', 'char', 'short', 'double'].includes(t.v))) { unsigned ||= t.v === 'unsigned'; if (!word || word === 'unsigned' || word === 'signed') word = t.v; next(); }
      else if (t.v === 'Adafruit_SSD1306' && !word) { next(); return { type: 'display', isStatic }; }
      else break;
    }
    if (!word) fail(`'${peek().v}'는 여기서 쓸 수 없는 형입니다.`);
    let type = unsigned ? { char: 'u8', short: 'u16' }[word] ?? 'u32' : KIND[word];
    if (is('*')) { if (type !== 'char') fail('포인터는 글자(const char*)에만 쓸 수 있습니다.'); next(); type = 'cstr'; while (QUALIFIERS.has(peek().v)) next(); }
    return { type, isStatic };
  }

  /* 식 */
  const common = (a, b) => (isFloat(a) || isFloat(b) ? 'float' : a === 'u32' || b === 'u32' ? 'u32' : 'int');
  function binary(op, a, b, line) {
    if (isText(a.t) || isText(b.t)) {
      if (op === '+' && (a.t === 'str' || b.t === 'str')) return { js: `(${cast('str', a)}+${cast('str', b)})`, t: 'str' };
      if ((op === '==' || op === '!=') && (a.t === 'str' || b.t === 'str')) return { js: `((${cast('str', a)}${op}=${cast('str', b)})?1:0)`, t: 'bool' };
      fail(`글자에는 '${op}'를 쓸 수 없습니다. String을 써 보세요.`, line);
    }
    if (op === '&&' || op === '||') return { js: `((${a.js}${op}${b.js})?1:0)`, t: 'bool' };
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) return { js: `((${a.js}${op}${b.js})?1:0)`, t: 'bool' };
    const t = ['<<', '>>'].includes(op) ? common(a.t, 'int') : common(a.t, b.t);
    if (isFloat(t)) { if (!'+-*/'.includes(op)) fail(`소수에는 '${op}'를 쓸 수 없습니다.`, line); return { js: `Math.fround(${a.js}${op}${b.js})`, t }; }
    if (op === '*') return { js: convert(t, `Math.imul(${a.js},${b.js})`), t };
    if (op === '/' || op === '%') return { js: convert(t, `$.${op === '/' ? 'div' : 'mod'}(${a.js},${b.js},${line})`), t };
    if (op === '>>' && t === 'u32') return { js: `(${a.js}>>>${b.js})`, t };
    return { js: convert(t, `${a.js}${op}${b.js}`), t };
  }
  function expression(level = 0) {
    if (level === BINARY.length) return unary();
    let left = expression(level + 1);
    while (peek().k === 'op' && BINARY[level].includes(peek().v)) { const op = next(); left = binary(op.v, left, expression(level + 1), op.line); }
    return left;
  }
  function assign() {
    const left = expression(), t = peek();
    if (is('?')) { next(); const a = assign(); eat(':'); const b = assign(); return { js: `(${left.js}?${a.js}:${b.js})`, t: isText(a.t) ? a.t : a.t === b.t ? a.t : common(a.t, b.t) }; }
    if (t.k === 'op' && /^(=|[-+*/%&|^]=|<<=|>>=)$/.test(t.v)) {
      if (!left.lvalue) fail('값을 넣을 수 없는 자리입니다.', t.line);
      next(); let right = assign();
      if (t.v !== '=') right = binary(t.v.slice(0, -1), left, right, t.line);
      check(left.t, right.t, t.line);
      return { js: `(${left.js}=${cast(left.t, right)})`, t: left.t };
    }
    return left;
  }
  const check = (to, from, line) => { if (from === 'void' || (isText(from) && !isText(to)) || (to === 'cstr' && !isText(from))) fail('형이 맞지 않는 값입니다.', line); };
  const args = () => { const list = []; eat('('); if (!is(')')) do list.push(assign()); while (is(',') && next()); eat(')'); return list; };
  function unary() {
    const t = peek();
    if (t.k === 'op') {
      if (t.v === '(' && startsType(1)) { next(); const { type } = typeName(); eat(')'); const e = unary(); return { js: convert(type, number(e, type)), t: type }; }
      if (t.v === '!') { next(); return { js: `(${unary().js}?0:1)`, t: 'bool' }; }
      if (t.v === '-' || t.v === '+' || t.v === '~') { next(); const e = unary(), type = isFloat(e.t) ? 'float' : common(e.t, 'int'); return { js: convert(type, `${t.v}(${e.js})`), t: type }; }
      if (t.v === '++' || t.v === '--') { next(); const e = unary(); if (!e.lvalue) fail('변수에만 쓸 수 있습니다.', t.line); return { js: `(${e.js}=${convert(e.t, `${e.js}${t.v[0]}1`)})`, t: e.t }; }
      if (t.v === '&' || t.v === '*') { next(); if (t.v === '&' && is('Wire')) return unary(); fail('포인터는 지원하지 않습니다.', t.line); }
    }
    return postfix();
  }
  const number = (e, type) => (isText(e.t) && type !== 'str' ? fail('글자를 숫자로 바꿀 수 없습니다.') : e.js);
  function primary() {
    const t = next();
    if (t.k === 'num') return { js: String(t.v), t: t.t };
    if (t.k === 'str') { let v = t.v; while (peek().k === 'str') v += next().v; return { js: JSON.stringify(v), t: 'cstr' }; }
    if (t.k === 'op' && t.v === '(') { const e = assign(); eat(')'); return { ...e, js: `(${e.js})`, lvalue: false }; }
    if (t.k !== 'id') fail(`'${t.v}'가 있을 자리가 아닙니다.`, t.line);
    if (is('(') && t.v in KIND) { const a = args(); if (a.length < 1) fail('값이 필요합니다.', t.line); return { js: a.length > 1 ? `$.num(${a.map((x) => x.js)})` : cast(KIND[t.v], a[0]), t: KIND[t.v] }; }
    const v = lookup(t.v);
    if (v) return { js: v.js, t: v.type, dims: v.dims, lvalue: !v.dims && v.type !== 'display' };
    if (is('(')) {
      const f = functions.get(t.v), a = args(); a.forEach((x) => x.t === 'void' && fail('값이 없는 함수입니다.', t.line));
      if (f) {
        if (a.length !== f.params.length) fail(`${t.v}()에는 값이 ${f.params.length}개 필요합니다.`, t.line);
        a.forEach((x, i) => !f.params[i].dims && check(f.params[i].type, x.t, t.line));
        return { js: `${f.js}(${a.map((x, i) => (f.params[i].dims ? x.js : cast(f.params[i].type, x)))})`, t: f.type };
      }
      if (GENERIC.has(t.v)) return { js: `$.${t.v}(${a.map((x) => x.js)})`, t: a.reduce((s, x) => common(s, x.t), 'int') };
      if (t.v in BUILTINS) return { js: `$.${t.v}(${a.map((x) => x.js)})`, t: BUILTINS[t.v] };
      fail(`${t.v}()는 아직 만들지 않았거나 여기서 지원하지 않는 함수입니다.`, t.line);
    }
    if (t.v in CONSTANTS) return { js: String(CONSTANTS[t.v]), t: 'int' };
    if (t.v in OBJECTS) return { js: `$.${t.v}`, t: OBJECTS[t.v] };
    return fail(`'${t.v}'라는 이름을 찾을 수 없습니다.`, t.line);
  }
  function postfix() {
    let e = primary();
    for (;;) {
      const t = peek();
      if (is('[')) {
        next(); const i = assign(); eat(']');
        if (e.dims) e = { js: `${e.js}[$.at(${i.js},${e.js}.length,${t.line})]`, t: e.t, dims: e.dims - 1, lvalue: e.dims === 1 };
        else if (isText(e.t)) e = { js: `$.char(${e.js},${i.js})`, t: 'char' };
        else fail('배열이 아닌 값입니다.', t.line);
      } else if (is('.')) {
        next(); const m = name(), type = METHODS[e.t]?.[m.v];
        if (!type) fail(`.${m.v}는 여기서 지원하지 않습니다.`, m.line);
        const a = args();
        const list = m.v.startsWith('print') ? [a[0]?.js ?? '""', JSON.stringify(a[0]?.t ?? 'cstr'), a[1]?.js].filter((x) => x !== undefined) : a.map((x) => x.js);
        e = { js: e.t === 'str' ? `$.text.${m.v}(${[e.js, ...list]})` : `${e.js}.${m.v}(${list})`, t: type };
      } else if (is('++') || is('--')) {
        next(); if (!e.lvalue) fail('변수에만 쓸 수 있습니다.', t.line);
        const now = `${e.js}=${convert(e.t, `${e.js}${t.v[0]}1`)}`;
        e = { js: `$.post(${e.js},${now})`, t: e.t };
      } else return e;
    }
  }

  /* 문장 */
  function initList(type, dims) {
    eat('{'); const items = [];
    while (!is('}')) { if (dims > 1) items.push(initList(type, dims - 1)); else { const e = assign(); check(type, e.t, peek().line); items.push(cast(type, e)); } if (!is(',')) break; next(); }
    eat('}'); return `[${items}]`;
  }
  function variables(base, isStatic) {
    const out = [];
    for (;;) {
      const id = name(), sizes = [];
      if (base === 'void') fail('void로는 변수를 만들 수 없습니다.', id.line);
      if (base === 'display') {
        const a = is('(') ? args() : []; const v = declare(id.v, 'display', id.line);
        out.push(`const ${v.js}=$.display(${a.map((x) => x.js)});`);
      } else {
        while (is('[')) { next(); sizes.push(is(']') ? 'null' : assign().js); eat(']'); }
        while (QUALIFIERS.has(peek().v)) next();
        let init = null;
        const letters = base === 'char' && sizes.length === 1; // char 이름[] = "글자"
        if (is('=') || (is('{') && !sizes.length)) {
          if (is('=')) next();
          if (letters && peek().k === 'str') init = primary().js;
          else if (sizes.length) init = `$.array([${sizes}],${initList(base, sizes.length)},${base === 'str' || base === 'cstr' ? '""' : 0})`;
          else if (is('{')) { next(); init = is('}') ? '0' : convert(base, assign().js); eat('}'); }
          else { const e = assign(); check(base, e.t, id.line); init = cast(base, e); }
        } else if (is('(')) { init = convert(base, args()[0]?.js ?? '0'); }
        init ??= letters ? fail('글자 배열은 값과 함께 만들어 주세요.', id.line) : sizes.length ? `$.array([${sizes}],null,${base === 'str' || base === 'cstr' ? '""' : 0})` : isText(base) ? '""' : '0';
        const v = letters ? declare(id.v, 'cstr', id.line) : declare(id.v, base, id.line, sizes.length);
        if (isStatic && scopes.length > 1) { statics.push(`let ${v.js};let ${v.js}_;`); out.push(`if(!${v.js}_){${v.js}_=1;${v.js}=${init};}`); } else out.push(`let ${v.js}=${init};`);
      }
      if (!is(',')) break; next();
    }
    eat(';'); return out.join('');
  }
  const scoped = (f) => { scopes.push(new Map()); const r = f(); scopes.pop(); return r; };
  const block = () => { eat('{'); let js = ''; while (!is('}')) { if (peek().k === 'end') fail("닫는 괄호 '}'가 부족합니다."); js += statement(); } next(); return js; };
  function statement() {
    const t = peek();
    if (is('{')) return `{${scoped(block)}}`;
    if (is(';')) { next(); return ';'; }
    if (startsType() && !(peek(1).v === '(')) { const { type, isStatic } = typeName(); return variables(type, isStatic); }
    if (t.k === 'id') switch (t.v) {
      case 'if': { next(); eat('('); const c = assign(); eat(')'); const a = scoped(statement); let b = ''; if (is('else')) { next(); b = `else{${scoped(statement)}}`; } return `if(${c.js}){${a}}${b}`; }
      case 'while': { next(); eat('('); const c = assign(); eat(')'); return `while(${c.js}){${scoped(statement)}}`; }
      case 'do': { next(); const body = scoped(statement); eat('while'); eat('('); const c = assign(); eat(')'); eat(';'); return `do{${body}}while(${c.js});`; }
      case 'for': return scoped(() => {
        next(); eat('('); const init = is(';') ? (next(), '') : startsType() ? variables(typeName().type, false) : list(';');
        const c = is(';') ? '' : assign().js; eat(';'); const step = is(')') ? (next(), '') : list(')').slice(0, -1);
        return `{${init}for(;${c};${step}){${scoped(statement)}}}`;
      });
      case 'switch': { next(); eat('('); const c = assign(); eat(')'); eat('{'); scopes.push(new Map()); let js = '';
        while (!is('}')) { if (is('case')) { next(); js += `case ${expression().js}:`; eat(':'); } else if (is('default')) { next(); eat(':'); js += 'default:'; } else if (peek().k === 'end') fail("닫는 괄호 '}'가 부족합니다."); else js += statement(); }
        next(); scopes.pop(); return `switch(${c.js}){${js}}`; }
      case 'return': { next(); if (is(';')) { next(); return 'return;'; } const e = assign(); eat(';'); if (current.type === 'void') fail('void 함수는 값을 돌려줄 수 없습니다.', t.line); return `return ${cast(current.type, e)};`; }
      case 'break': case 'continue': next(); eat(';'); return `${t.v};`;
      case 'struct': case 'class': case 'enum': case 'typedef': case 'template': fail(`${t.v}는 지원하지 않습니다.`);
    }
    return list(';');
  }
  function list(end) { let js = assign().js; while (is(',')) { next(); js += `,${assign().js}`; } eat(end); return `${js};`; }

  /* 파일 전체. 함수 이름을 먼저 모아 순서와 상관없이 부를 수 있게 합니다 */
  let current = null, depth = 0;
  for (p = 0; peek().k !== 'end'; ) {
    if (depth === 0 && startsType()) {
      const { type } = typeName(), id = peek();
      if (type !== 'display' && id.k === 'id' && is('(', 1)) {
        next(); next(); const params = [];
        const isFunction = is(')') || is('void') || startsType();
        if (isFunction) {
          if (is('void') && is(')', 1)) next();
          while (!is(')')) { const pt = typeName().type; if (is('&')) fail('참조(&)는 지원하지 않습니다.'); const pn = name(); let dims = 0; while (is('[')) { dims++; next(); if (!is(']')) next(); eat(']'); } params.push({ type: pt, name: pn.v, dims }); if (is(',')) next(); else break; }
          eat(')');
          if (is('{')) { if (functions.has(id.v)) fail(`${id.v}()를 두 번 만들었습니다.`, id.line); functions.set(id.v, { js: `${id.v}$f`, type, params }); }
        }
      }
      continue;
    }
    if (is('{')) depth++; if (is('}')) depth--; p++;
  }
  let js = '';
  for (p = 0; peek().k !== 'end'; ) {
    if (is(';')) { next(); continue; }
    if (!startsType()) fail(peek().v === '}' ? "여는 괄호보다 닫는 괄호 '}'가 많습니다." : `'${peek().v}'는 함수 밖에서 쓸 수 없습니다.`);
    const { type } = typeName();
    if (type !== 'display' && functions.has(peek().v) && is('(', 1)) {
      const f = functions.get(next().v); while (!is(')')) next(); next();
      if (is(';')) { next(); continue; }
      current = f; scopes.push(new Map()); const ps = f.params.map((x) => declare(x.name, x.type, peek().line, x.dims).js);
      js += `function ${f.js}(${ps}){${scoped(block)}${type === 'void' ? '' : 'return 0;'}}\n`; scopes.pop(); current = null;
    } else js += `${variables(type, false)}\n`;
  }
  for (const f of ['setup', 'loop']) if (!functions.has(f)) fail(`void ${f}() 함수가 필요합니다.`);
  return `${statics.join('')}\n${js}return{setup:setup$f,loop:loop$f};`;
}
