// Zwei echte Browser in einer Welt; baut nur mit Maus und Tastatur. Aufruf: node test/duo.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { World } from '../public/sim.js'; import { globe } from '../public/globe.js';
const { chromium } = createRequire('/opt/node-tools/')('playwright'), out = process.argv[2], dir = fs.mkdtempSync('/tmp/duo-');
const w = new World(null, Date.now(), 2), { at, M, R } = globe(2); while (w.share < .03) w.sink(50); w.events = []; w.up.hose = 6; w.money = w.earned = 2000; fs.writeFileSync(dir + '/duowelt1.json', JSON.stringify(w.save()));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: '8200', DATA_DIR: dir }, stdio: 'inherit' }); await new Promise(r => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const open = async name => { const p = await (await b.newContext({ viewport: { width: 800, height: 450 } })).newPage(); p.on('pageerror', e => console.log(name, 'FEHLER', e.message)); await p.goto('http://localhost:8200/?w=duowelt1'); await p.fill('#name', name); await p.click('#play'); await p.waitForTimeout(900); return p; };
try {
  const [A, B] = await Promise.all([open('Ben'), open('Anna')]); await A.mouse.move(400, 225); await A.waitForTimeout(300);
  // Ben kauft im Laden, stellt die Pumpe ans Wasser und zieht das Rohr mit der Maus bis zur Ausleerstation
  const wait = ms => A.waitForTimeout(ms), c = (u, v) => at(2, M / 2 + u - 28, M / 2 + v - 30);
  const see = (from, to) => A.evaluate(([f, t, R]) => { const o = __ozean, P = o.P, a = o.up(t); P.n.copy(o.up(f)); P.f.copy(a).sub(P.n); P.f.addScaledVector(P.n, -P.f.dot(P.n)).normalize(); P.pitch = -Math.atan2(1.55, P.n.distanceTo(a) * R); }, [from, to, R]);
  await A.keyboard.press('KeyE'); await A.locator('#shelf .buy', { hasText: 'Mundgröße' }).locator('button').click(); await A.locator('#tabs button', { hasText: 'Bauteile' }).click(); await A.locator('#shelf .buy', { hasText: 'Saugt Wasser' }).locator('button').first().click(); await wait(400); await A.keyboard.press('KeyE'); await wait(300); console.log('gekauft', await A.evaluate(() => JSON.stringify(__ozean.G.inv)));
  await A.keyboard.press('Digit3'); await see(c(32, 21), c(34, 21)); await wait(700); await A.mouse.down(); await wait(250); await A.mouse.up();
  await A.keyboard.press('Digit2'); for (const [i, v] of [22, 23, 24, 25].entries()) { await see(c(32, v), c(34, v)); await wait(450); if (!i) await A.mouse.down(); await wait(350); } await A.mouse.up(); await wait(800);
  const r = p => p.evaluate(() => ({ litres: __ozean.S.litres, cash: __ozean.S.cash, bauten: [...__ozean.layout.values()].map(b => `${b.t} ${b.s}`), money: Math.round(__ozean.S.money) }));
  console.log('Ben', JSON.stringify(await r(A))); console.log('Anna', JSON.stringify(await r(B)), 'Mundgröße für alle:', await B.evaluate(() => __ozean.G.sk.size));
  await B.evaluate(([a, b]) => { const o = __ozean, P = o.P; P.n.copy(o.up(a)); P.f.copy(o.up(b)).sub(P.n).normalize(); P.pitch = -.12; }, [c(29, 20), c(33, 23)]); await wait(1500); await B.screenshot({ path: out + '/7duo.png' });
} finally { await b.close(); srv.kill(); }
