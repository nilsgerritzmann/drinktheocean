// Zwei echte Browser in einer Welt; baut nur mit Maus und Tastatur. Aufruf: node test/duo.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { World } from '../public/sim.js';
const { chromium } = createRequire('/opt/node-tools/')('playwright'), out = process.argv[2], dir = fs.mkdtempSync('/tmp/duo-');
const w = new World(); w.money = w.earned = 2000; fs.writeFileSync(dir + '/duowelt1.json', JSON.stringify(w.save()));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: '8200', DATA_DIR: dir }, stdio: 'inherit' }); await new Promise(r => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const open = async name => { const p = await (await b.newContext({ viewport: { width: 800, height: 450 } })).newPage(); p.on('pageerror', e => console.log(name, 'FEHLER', e.message)); await p.goto('http://localhost:8200/?w=duowelt1'); await p.fill('#name', name); await p.click('#go button'); await p.waitForTimeout(900); return p; };
try {
  const [A, B] = await Promise.all([open('Nils'), open('Anna')]); await A.mouse.move(400, 225); await A.waitForTimeout(300);
  const at = (x, z, tx, tz) => A.evaluate(([x, z, tx, tz]) => { const P = __ozean.P; Object.assign(P, { x, z, y: .6, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: -Math.atan2(1.62, Math.hypot(tx - x, tz - z)) }); }, [x, z, tx, tz]);
  const wait = ms => A.waitForTimeout(ms);
  await A.keyboard.press('Digit3'); await at(87, 138, 91, 133); await wait(700); await A.mouse.down(); await wait(250); await A.mouse.up();
  await A.keyboard.press('Digit2'); for (const [i, z] of [135, 137, 139].entries()) { await at(87, 138, 91, z); await wait(450); if (!i) await A.mouse.down(); await wait(350); } await A.mouse.up(); await wait(800);
  const r = p => p.evaluate(() => ({ litres: __ozean.S.litres, cash: __ozean.S.cash, bauten: [...__ozean.layout.values()].map(b => `${b.t} ${b.i % 80},${b.i / 80 | 0} ${b.s}`), money: Math.round(__ozean.S.money) }));
  console.log('Nils', JSON.stringify(await r(A))); console.log('Anna', JSON.stringify(await r(B)));
  await B.evaluate(() => Object.assign(__ozean.P, { x: 84, z: 146, yaw: -.35, pitch: -.1 })); await wait(1200); await B.screenshot({ path: out + '/7duo.png' });
} finally { await b.close(); srv.kill(); }
