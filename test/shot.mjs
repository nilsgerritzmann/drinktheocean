// Spielt die Solo-Version im Browser an und macht Bilder. Aufruf: node test/shot.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright'); const out = process.argv[2];
const srv = spawn('python3', ['-m', 'http.server', '8123', '-d', 'public'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('FEHLER', e.message)); p.on('console', m => ['error'].includes(m.type()) && !/404/.test(m.text()) && console.log('konsole', m.text().slice(0, 500)));
  await p.goto('http://localhost:8123/'); await p.waitForTimeout(3000); await p.screenshot({ path: out + '/1start.png' });
  await p.fill('#name', 'Nils'); await p.click('#go button'); await p.waitForTimeout(1200); await p.mouse.move(640, 360); await p.waitForTimeout(300); const G = (f, a) => p.evaluate(f, a);
  await p.screenshot({ path: out + '/2blick.png' });
  // echt spielen: zum Wasser laufen, Mund füllen, ausleeren
  await G(() => { const o = __ozean; o.P.f.copy(o.up(o.shore)).sub(o.P.n); o.P.f.addScaledVector(o.P.n, -o.P.f.dot(o.P.n)).normalize(); o.P.pitch = -.2; }); await p.keyboard.down('KeyW'); for (let i = 0; i < 40; i++) { await p.waitForTimeout(150); if (await G(() => __ozean.aim.water >= 0)) break; } await p.waitForTimeout(250); await p.keyboard.up('KeyW');
  await p.mouse.down(); await p.waitForTimeout(6500); await p.screenshot({ path: out + '/3trinken.png' }); await p.mouse.up(); console.log('Mund', await G(() => JSON.stringify(__ozean.G) + ' verdient ' + __ozean.S.earned));
  await p.keyboard.press('KeyH'); await p.waitForTimeout(200); await G(() => { const o = __ozean; o.P.n.copy(o.up(32 + 28 * 60 + 2 * 3600)); }); await p.waitForTimeout(1600); console.log('Nach Ausleeren', await G(() => __ozean.G.m + ' L, verdient ' + __ozean.S.earned.toFixed(2)));
  await G(() => { const o = __ozean, w = o.solo.w, c = (u, v) => 2 * 3600 + v * 60 + u; w.money = w.earned = 1e6; const g = w.me('ich'); g.pail = 2; g.straw = 3; g.mouth = 3; g.p = 20; g.m = 15; for (const k of ['pipe', 'pump', 'filter', 'station', 'desal', 'bottle', 'belt']) g.inv[k] = 30;
    const a = (t, u, v, d = 2) => { const e = w.act('ich', { a: 'build', t, i: c(u, v), d }); if (e) console.error(t, u, v, e); }; w.up.pump = 5; w.up.mach = 5; w.up.pipe = 4;
    a('filter', 34, 25); a('pipe', 34, 24); a('pipe', 34, 23); a('pipe', 34, 22); a('pump', 34, 21); a('pump', 33, 22); a('belt', 36, 25); a('belt', 36, 24); a('bottle', 36, 23); a('desal', 36, 22); a('filter', 36, 21); a('pump', 36, 20);
    o.P.n.copy(o.up(c(30, 19))); o.P.f.copy(o.up(c(36, 22))).sub(o.P.n).normalize(); o.P.pitch = -.15; o.slot(3); });
  await p.waitForTimeout(6000); await p.screenshot({ path: out + '/4anlage.png' });
  await p.keyboard.press('KeyE'); await p.waitForTimeout(500); await p.keyboard.press('KeyE');
  await G(() => { const o = __ozean, w = o.solo.w; for (let i = 0; i < 21600; i++) { const u = o.up(i); if (u.y > .55 + .12 * Math.sin(u.x * 9)) w.take(i, 1e9); } let k = -1; for (let i = 0; i < 21600 && k < 0; i++) { const u = o.up(i); if (o.LV[i] && u.y > .4 && u.y < .6 && u.z > .6) k = i; } const t = o.up(k), y = o.up(2 * 3600 + 30 * 60 + 30); o.P.n.copy(t).lerp(y, .16).normalize(); o.P.f.copy(t).sub(o.P.n).normalize(); o.P.pitch = -.1; o.slot(1); }); await p.waitForTimeout(2500); await p.screenshot({ path: out + '/5boden.png' });
  await p.keyboard.press('KeyG'); await p.waitForTimeout(800); await p.screenshot({ path: out + '/6kugel.png' }); console.log('Zeichnen', JSON.stringify(await G(() => __ozean.draw())));
} finally { await b.close(); srv.kill(); }
