// 펌웨어 소스의 글꼴과 트리 그림을 src/firmware-data.js로 옮깁니다.
// 사용: node tools/extract.mjs <glcdfont.c> <trees_px.h>
import { readFileSync, writeFileSync } from 'node:fs';
const [fontPath, treePath] = process.argv.slice(2);
const strip = (s) => s.replace(/\/\/.*$/gm, '');
const nums = (s) => s.match(/0x[0-9a-f]+|-?\d+/gi).map(Number);
const f = strip(readFileSync(fontPath, 'utf8'));
const font = nums(f.match(/font\[\][^{]*\{([\s\S]*?)\};/)[1]);
const t = readFileSync(treePath, 'utf8');
const arr = (name) => nums(t.match(new RegExp(name + '\\[[^=]*=\\s*\\{([\\s\\S]*?)\\};'))[1]);
const b64 = (a) => Buffer.from(a).toString('base64');
const defs = [...t.matchAll(/\{TREE(\d), TREE\d_LIGHTS, (\d+), (-?\d+), (-?\d+), (true|false), "([^"]+)", (-?\d+)\}/g)];
const trees = defs.map((m) => {
  const l = arr(`TREE${m[1]}_LIGHTS`);
  return { bmp: b64(arr(`TREE${m[1]}`)), lights: Array.from({ length: +m[2] }, (_, i) => l.slice(i * 3, i * 3 + 3)), starX: +m[3], starY: +m[4], filled: m[5] === 'true', name: m[6], dy: +m[7] };
});
const starNames = t.match(/STAR_NAME\[STAR_N\] = \{([^}]*)\}/)[1].match(/[A-Z]+/g);
const stars = starNames.map((name, i) => ({ name, bmp: b64(arr(`STAR${i}`)) }));
if (font.length !== 1280 || trees.length !== 5 || stars.length !== 5) throw new Error(`개수 불일치 ${font.length} ${trees.length} ${stars.length}`);
writeFileSync(new URL('../src/firmware-data.js', import.meta.url), `// tools/extract.mjs가 만든 파일입니다. 직접 고치지 않습니다.\nexport const FONT = ${JSON.stringify(b64(font))};\nexport const TREES = ${JSON.stringify(trees)};\nexport const STARS = ${JSON.stringify(stars)};\n`);
console.log('font', font.length, 'trees', trees.map((x) => x.name), 'stars', starNames);
