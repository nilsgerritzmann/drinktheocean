// Spielt auf einem nachgestellten Handy, nur mit Fingern. Aufruf: node test/handy.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright'); const out = process.argv[2];
const srv = spawn('python3', ['-m', 'http.server', '8124', '-d', 'public'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
async function phone(name, W, Hh) {
  const c = await b.newContext({ viewport: { width: W, height: Hh }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await c.newPage(), G = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), pic = n => p.screenshot({ path: `${out}/h${name}${n}.png` }); p.on('pageerror', e => console.log(name, 'FEHLER', e.message, (e.stack || '').split('\n')[1]));
  const cdp = await c.newCDPSession(p), pts = new Map(), send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ id, x, y })) });
  const put = async (id, x, y) => { const n = !pts.has(id); pts.set(id, [x, y]); await send(n ? 'touchStart' : 'touchMove'); }, off = async id => { pts.delete(id); await send(pts.size ? 'touchMove' : 'touchEnd'); };
  const mid = async s => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await p.goto('http://localhost:8124/'); await wait(2000); await pic(1); await p.tap('#play'); await wait(1200); await pic(2);
  // Umsehen: rechts wischen dreht
  const f0 = await G(() => __ozean.P.f.toArray()); await put(1, W * .7, Hh * .4); for (let i = 1; i < 8; i++) await put(1, W * .7 - i * 12, Hh * .4); await off(1); console.log(name, 'gedreht', await G(f => +(Math.acos(Math.min(1, __ozean.P.f.toArray().reduce((n, v, i) => n + v * f[i], 0))) * 57.3).toFixed(0), f0), 'Grad');
  // Laufen: Steuerknüppel nach vorn, bis Wasser im Blick ist, dann mit dem zweiten Finger trinken
  const face = () => G(() => { const o = __ozean; o.P.f.copy(o.up(o.shore)).sub(o.P.n); o.P.f.addScaledVector(o.P.n, -o.P.f.dot(o.P.n)).normalize(); o.P.pitch = -.2; }); await face(); const sx = 84, sy = Hh > W ? Hh - 190 : Hh - 104; await put(2, sx, sy); await put(2, sx, sy - 40); await wait(200); await pic(3);
  for (let i = 0; i < 40; i++) { await wait(150); if (await G(() => __ozean.aim.water >= 0)) break; } const a = await mid('#tact'); await put(3, ...a); await wait(300); await off(2); await wait(5500); await off(3); console.log(name, 'Mund', await G(() => __ozean.G.m.toFixed(2)));
  await G(() => { const o = __ozean; o.P.n.copy(o.up(o.at(2, o.g.GRID / 2 + 4, o.g.GRID / 2 - 3))); }); await wait(1500); console.log(name, 'verdient', await G(() => __ozean.S.earned.toFixed(2)));
  // Laden und Bauen: Pumpe antippen, Rohr mit gehaltenem Finger ziehen
  await G(() => { const w = __ozean.solo.w; while (w.share < .05) w.sink(50); w.events = []; w.money = 5000; w.up.hose = 20; }); await wait(300); await p.tap('#tshop'); await wait(400); await pic(4); await p.locator('#tabs button', { hasText: 'Bauteile' }).tap(); await wait(300); await pic(7); await p.locator('#shelf .buy', { hasText: '10 × Rohr' }).locator('button').first().tap(); await p.locator('#shelf .buy', { hasText: 'Pumpe' }).filter({ hasText: 'Saugt Wasser' }).locator('button').first().tap(); await p.tap('#close'); await wait(300); console.log(name, 'gekauft', await G(() => JSON.stringify(__ozean.G.inv)));
  await G(() => { const o = __ozean, h = o.g.GRID / 2, c = (u, v) => o.up(o.at(2, h + u, h + v)); o.P.n.copy(c(3, -8)); o.P.f.copy(c(6, -9)).sub(o.P.n); o.P.f.addScaledVector(o.P.n, -o.P.f.dot(o.P.n)).normalize(); o.P.pitch = -.35; }); await wait(300);
  const xy = (u, v) => G(([u, v]) => { const o = __ozean, h = o.g.GRID / 2, q = o.up(o.at(2, h + u, h + v)), g = o.ground(q.x, q.y, q.z); q.multiplyScalar(o.g.RAD + g).project(o.cam); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; }, [u, v]);
  await p.locator('.slot', { hasText: 'Pumpe' }).tap(); const z = await xy(6, -8); console.log(name, 'tippt auf', z.map(Math.round).join()); await put(4, ...z); await wait(60); await off(4); await wait(500);
  await p.locator('.slot', { hasText: 'Rohr' }).tap(); await put(5, ...await xy(6, -7)); await wait(450); for (const v of [-6.5, -6, -5.5, -5]) { await put(5, ...await xy(6, Math.round(v))); await wait(250); } await off(5); await wait(700); await pic(5); console.log(name, 'Anlage', await G(() => [...__ozean.layout.values()].map(b => b.t + ':' + b.s).join(' ') + ' ' + __ozean.S.litres + ' L/s'));
  await p.tap('#tglobe'); await wait(500); await pic(6); await c.close();
}
try { await Promise.all([phone('quer', 844, 390), phone('hoch', 390, 844)]); } finally { await b.close(); srv.kill(); }
