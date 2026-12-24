// Smoke checks: run with `node tests/smoke.mjs` (no browser needed).
import { readFileSync, existsSync } from 'node:fs';
const html = readFileSync('index.html', 'utf8');
const js = readFileSync('src/main.js', 'utf8');
let fail = 0;
const check = (name, ok) => { console.log((ok ? 'PASS' : 'FAIL'), name); if (!ok) fail++; };

// every DOM id the JS looks up exists in the HTML
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
const used = new Set([...js.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]));
check('all JS element ids exist in HTML', [...used].every(id => ids.has(id)));

// controls for every device family
for (const [name, needle] of [
  ['keyboard WASD', 'KeyW'], ['mouse drag camera', 'pointermove'],
  ['touch joystick', 'joyBase'], ['attack button', 'btnCast'],
  ['jump/crouch/prone buttons', 'btnProne'], ['gamepad polling', 'pollGamepad'],
  ['gamepad connect toast', 'gamepadconnected'], ['landscape lock', "orientation?.lock"],
  ['rotate hint', 'rotateHint'], ['auto quality', "applyQuality"],
  ['bloom post-processing', 'UnrealBloomPass'], ['warrior loader', 'warrior.part'],
  ['six elements', "'Earth'"], ['LazyDanger tag', 'LazyDanger'],
]) check(name, js.includes(needle) || html.includes(needle));

// warrior model parts decode back to a valid GLB
let b64 = '';
for (let i = 1; existsSync(`assets/models/warrior.part${i}.txt`); i++)
  b64 += readFileSync(`assets/models/warrior.part${i}.txt`, 'utf8').trim();
const buf = Buffer.from(b64, 'base64');
check('warrior parts present', b64.length > 1000000);
check('warrior GLB magic', buf.readUInt32LE(0) === 0x46546c67);
check('warrior GLB size matches header', buf.readUInt32LE(8) === buf.length);

const manifest = JSON.parse(readFileSync('assets/manifest.json', 'utf8'));
check('manifest parses with warrior entry',
  manifest.assets.some(a => a.id.includes('mythical_warrior') && a.enabled));

console.log(fail ? `\n${fail} check(s) FAILED` : '\nAll smoke checks passed');
process.exit(fail ? 1 : 0);
