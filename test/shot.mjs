// Spielt die Solo-Version im Browser an und macht Bilder. Aufruf: node test/shot.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright'); const out = process.argv[2];
const srv = spawn('python3', ['-m', 'http.server', '8123', '-d', 'public'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const watch = p => { p.on('pageerror', e => console.log('FEHLER', e.message, (e.stack || '').split('\n')[1])); p.on('console', m => m.type() === 'error' && !/404|ERR_/.test(m.text()) && console.log('konsole', m.text().slice(0, 500))); };
// Anlage mit allen Stufen neben der Ausleerstation
const plant = () => { const o = __ozean, w = o.solo.w, { GRID } = o.g, c = (u, v) => o.at(2, GRID / 2 + u, GRID / 2 + v), g = w.me('ich'); w.money = 54321; for (const k of ['pipe', 'pump', 'filter', 'station', 'desal', 'fizz', 'lemo', 'bottle', 'belt']) g.inv[k] = 30; w.up.hose = 200; w.up.pump = 15;
  const a = (t, u, v, d = 2) => { const e = w.act('ich', { a: 'build', t, i: c(u, v), d }); if (e) console.error(t, u, v, e); }; ['belt', 'belt', 'bottle', 'lemo', 'fizz', 'desal', 'filter', 'pump'].forEach((t, k) => a(t, 6, -5 - k)); a('pipe', 5, -5); a('pipe', 5, -6); a('pipe', 5, -7); a('pump', 5, -8); a('filter', 7, -5); a('pump', 7, -6);
  o.P.n.copy(o.up(c(0, -10))); o.P.f.copy(o.up(c(6, -8))).sub(o.P.n).normalize(); o.P.pitch = -.2; o.slot(3); };
const dry = p => { const w = __ozean.solo.w; while (w.share < p) w.sink(w.left * .02); w.events = []; };
// an die Küste stellen, Blick übers Land, das gerade frei geworden ist
const coast = () => { const o = __ozean, { CELLS, OFFICE, dist } = o.g; let b = 1e9, k = 0; for (let i = 0; i < CELLS; i++) if (o.wet(i)) { const d = dist(i, OFFICE); if (d < b) { b = d; k = i; } } const t = o.up(k), y = o.up(OFFICE); o.P.n.copy(t).lerp(y, Math.min(.5, 14 / b)).normalize(); o.P.f.copy(t).sub(o.P.n).addScaledVector(o.P.n, 0).normalize(); o.P.f.addScaledVector(o.P.n, -o.P.f.dot(o.P.n)).normalize(); o.P.pitch = -.15; o.slot(0); };
const desk = async () => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); watch(p); const G = (f, a) => p.evaluate(f, a); await p.goto('http://localhost:8123/'); await p.waitForTimeout(2500); await p.click('#more'); await p.screenshot({ path: out + '/1start.png' }); await p.click('#less');
  await p.fill('#name', 'Ben'); await p.click('#play'); await p.waitForTimeout(1500); await p.mouse.move(640, 360); await p.waitForTimeout(300); await p.screenshot({ path: out + '/2blick.png' });
  await G(() => { const o = __ozean; o.P.f.copy(o.up(o.shore)).sub(o.P.n); o.P.f.addScaledVector(o.P.n, -o.P.f.dot(o.P.n)).normalize(); o.P.pitch = -.2; }); await p.keyboard.down('KeyW'); for (let i = 0; i < 120; i++) { await p.waitForTimeout(150); if (await G(() => __ozean.aim.water >= 0 && __ozean.g.dist(__ozean.P.c, __ozean.shore) < 5)) break; } await p.waitForTimeout(250); await p.keyboard.up('KeyW');
  await p.mouse.down(); await p.waitForTimeout(6000); await p.mouse.up(); console.log('Mund', await G(() => __ozean.G.m)); await G(() => __ozean.P.n.copy(__ozean.up(__ozean.at(2, __ozean.g.GRID / 2 + 4, __ozean.g.GRID / 2 - 3)))); await p.waitForTimeout(1500); console.log('verdient', await G(() => __ozean.S.earned.toFixed(2)));
  await p.keyboard.press('KeyE'); await p.waitForTimeout(500); await p.screenshot({ path: out + '/3laden.png' }); await p.keyboard.press('KeyE');
  await G(dry, .72); await G(plant); await p.waitForTimeout(3500); await p.screenshot({ path: out + '/4anlage.png' }); console.log('Anlage', await G(() => [...__ozean.layout.values()].map(b => b.t + ':' + b.s).join(' ')), await G(() => JSON.stringify(__ozean.draw())));
  await p.keyboard.press('KeyG'); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/5kugel.png' }); await p.close();
};
const land = async () => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); watch(p); const G = (f, a) => p.evaluate(f, a); await p.goto('http://localhost:8123/'); await p.waitForTimeout(1500); await p.click('#play'); await p.waitForTimeout(800); for (const s of [.08, .25, .6, .85]) { await G(dry, s); await p.waitForTimeout(1700); await G(coast); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/6land${s}.png` }); } await p.close(); };
try { await Promise.all([desk(), land()]); } finally { await b.close(); srv.kill(); }
