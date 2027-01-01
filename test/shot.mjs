// Spielt die Solo-Version im Browser an und macht Bilder. Aufruf: node test/shot.mjs <Ausgabeordner>
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire('/opt/node-tools/')('playwright'); const out = process.argv[2];
const srv = spawn('python3', ['-m', 'http.server', '8123', '-d', 'public'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('FEHLER', e.message)); p.on('console', m => m.type() === 'error' && console.log('konsole', m.text()));
  await p.goto('http://localhost:8123/'); await p.waitForTimeout(2500); await p.screenshot({ path: out + '/1start.png' });
  await p.fill('#name', 'Nils'); await p.click('#go button'); await p.waitForTimeout(1500);
  const G = (f, a) => p.evaluate(f, a);
  // echt spielen: zum Wasser laufen und trinken
  await p.keyboard.down('KeyW'); await p.waitForTimeout(3500); await p.keyboard.up('KeyW'); await p.mouse.move(640, 360); await p.waitForTimeout(300); await G(() => { __ozean.P.pitch = -.4; __ozean.P.yaw = 0; }); await p.waitForTimeout(300); await p.mouse.down(); await p.waitForTimeout(3000); await p.screenshot({ path: out + '/2trinken.png' }); await p.mouse.up();
  console.log('Position', await G(() => [__ozean.P.x, __ozean.P.y, __ozean.P.z, __ozean.S.earned].map(v => +v.toFixed(2)).join()));
  // Anlage bauen
  await G(() => { const w = __ozean.solo.w; w.money = 1e7; w.earned = 1e7; const a = (t, x, z, d = 2) => { const e = w.act('ich', { a: 'build', t, x, z, d }); if (e) console.error(t, x, z, e); };
    let z = 69; while (!w.waterNear(45, z - 3, 3)) z--; z -= 2; while (w.wet(45, z - 3)) z++; window.pz = z;
    a('pump', 45, z - 2); a('pump', 44, z - 1); a('pipe', 45, z - 1); for (let q = z; q < 69; q++) a('pipe', 45, q); a('filter', 45, 69);
    a('pump', 48, z - 1); a('pipe', 48, z); a('filter', 48, z + 1); a('desal', 48, z + 2); a('bottle', 48, z + 3, 2); for (let q = z + 4; q < 70; q++) a('belt', 48, q, 2); if (z + 4 <= 70) w.act('ich', { a: 'turn', x: 48, z: 69, d: 2 }); w.b.delete(70 * 80 + 48); a('belt', 48, 70, 3);
    a('filter', 51, 70); Object.assign(__ozean.P, { x: 101.5, z: 131, y: .6, yaw: 2.55, pitch: -.3  }); });
  await p.waitForTimeout(1500); await p.screenshot({ path: out + '/3anlage.png' });
  await p.keyboard.press('KeyE'); await p.waitForTimeout(500); await p.screenshot({ path: out + '/4laden.png' }); await p.keyboard.press('KeyE');
  await G(() => { const w = __ozean.solo.w; w.left = 1e7 * .36; w.tick(1); let q = 64; while (!w.waterNear(46, q - 1, 3)) q--; w.act('ich', { a: 'build', t: 'pump', x: 46, z: q, d: 0 }); for (let k = q + 1; k < 70; k++) w.act('ich', { a: 'build', t: 'pipe', x: 46, z: k, d: 0 }); Object.assign(__ozean.P, { x: 105, z: 118, y: 0, yaw: 1.1, pitch: -.2 }); }); await p.waitForTimeout(3500); await p.screenshot({ path: out + '/5tief.png' });
  await G(() => { const w = __ozean.solo.w; w.left = .1; w.tick(1); }); await p.waitForTimeout(1500); await p.screenshot({ path: out + '/6ende.png' });
  console.log('Zeichenaufrufe', JSON.stringify(await G(() => __ozean.draw())));
} finally { await b.close(); srv.kill(); }
