// Alte Welt (bis Version 4, kleinere Kugel) online öffnen: Client und Server müssen dieselbe Kugel benutzen, sonst stehen alle Bauten woanders.
// Aufruf: node test/altwelt.mjs <Ausgabeordner> [Ordner mit server.js]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { World } from '../public/sim.js'; import { globe } from '../public/globe.js';
const { chromium } = createRequire('/opt/node-tools/')('playwright'), out = process.argv[2], root = process.argv[3] || '.', dir = fs.mkdtempSync('/tmp/alt-');
const w = new World({ ...new World(null, Date.now(), 2).save(), v: 4, size: undefined, b: [] }, Date.now()), g = globe(2, 1), M = g.M, at = (u, v) => g.at(2, M / 2 + u, M / 2 + v);
const b0 = []; for (let u = -3; u < 3; u++) b0.push([at(u, 6), 'pipe', 0]); b0.push([at(-4, 6), 'tower', 1], [at(3, 6), 'station', 0], [at(-1, 9), 'wind', 0], [at(2, 9), 'filter', 1]);
fs.writeFileSync(dir + '/altewelt1.json', JSON.stringify({ ...w.save(), v: 4, size: undefined, b: b0 }));
const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT: '8201', DATA_DIR: dir }, stdio: 'inherit' }); await new Promise(r => setTimeout(r, 800));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.on('pageerror', e => { bad++; console.log('FEHLER', e.message); }); await p.goto('http://localhost:8201/?w=altewelt1'); await p.waitForTimeout(1200); await p.fill('#name', 'Ben'); await p.click('#play'); await p.waitForTimeout(1500);
  const r = await p.evaluate(([f, t]) => { const o = __ozean, P = o.P, a = o.up(t); P.n.copy(o.up(f)); P.f.copy(a).sub(P.n); P.f.addScaledVector(P.n, -P.f.dot(P.n)).normalize(); P.pitch = -.15; return { M: o.g.GRID, bauten: o.layout.size }; }, [at(0, 0), at(0, 7)]); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/altwelt.png' });
  const ok = r.M === M && r.bauten === b0.length && !bad; console.log(ok ? 'OK' : 'FALSCH', JSON.stringify(r), 'Server', M, b0.length); process.exitCode = ok ? 0 : 1;
} finally { await b.close(); srv.kill(); }
