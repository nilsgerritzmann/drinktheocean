import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
import { globe } from '../public/globe.js';
const { R, CELLS, OFFICE, DIR, H, dist } = globe(3); let nah = 0, d0 = 1e9; for (let i = 0; i < CELLS; i++) if (H[i] < -.1 && dist(i, OFFICE) < d0) { d0 = dist(i, OFFICE); nah = i; }
const ort = i => [0, 1, 2].map(k => DIR[i * 3 + k] * (R + .5)), trinken = { a: 'pos', p: ort(nah), f: [1, 0, 0], u: 1, t: nah }, leeren = { a: 'pos', p: ort(OFFICE), f: [1, 0, 0], u: 0, t: -1 };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ozean-')); const sleep = ms => new Promise(r => setTimeout(r, ms));
async function up() { const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', DATA_DIR: dir } }); const port = await new Promise((r, j) => { p.stdout.on('data', d => r(/Port (\d+)/.exec(d)[1])); p.stderr.on('data', d => j(new Error(d))); }); return { p, port, stop: () => new Promise(r => { p.on('exit', r); p.kill(); }) }; }
function join(port, w, n, name, crew = 3) { const ws = new WebSocket('ws://localhost:' + port), c = { ws, send: m => ws.send(JSON.stringify(m)), ev: [] }; ws.on('error', () => {}); return new Promise((ok, no) => { ws.on('open', () => c.send({ a: 'join', w, pid: 'spieler-nummer-' + n + '-test', name, crew })); ws.on('close', () => { c.closed = true; no(new Error('zu')); }); ws.on('message', d => { const m = JSON.parse(d); c[m.k] = m; if (m.k === 'e') c.ev.push(...m.e); if (m.k === 'hi') ok(c); }); }); }
test('Zwei Spieler teilen Konto, Werkzeug bleibt persönlich, Welt überlebt Neustart', async () => {
  let s = await up(); const a = await join(s.port, 'welt1234', 1, 'Ben'), b = await join(s.port, 'welt1234', 2, '<b>Anna</b>'), x = await join(s.port, 'andere12', 3, 'Fremd');
  const welt = async w => (await fetch(`http://localhost:${s.port}/welt?w=${w}`)).json(); assert.equal(a.hi.s.crew, 3); assert.equal((await welt('welt1234')).crew, 3); assert.equal(await welt('gibtsnicht'), null); assert.equal(await welt('../x'), null);
  a.send(trinken); await sleep(1500); assert.ok(a.g.g.m > .3, 'Ben hat Wasser im Mund'); assert.equal(b.s.s.money, 0); a.send(leeren); await sleep(700);
  assert.ok(b.s.s.money > .4, 'Annas Konto steigt, wenn Ben ausleert'); assert.equal(b.s.p.length, 2); assert.equal(x.s.s.money, 0); assert.equal(x.s.p.length, 1);
  a.send({ a: 'gear', id: 'pail' }); await sleep(200); assert.equal(a.no.t, 'Zu teuer');
  a.ws.send('kaputt{'); a.ws.send('[]'); a.ws.send('null'); for (let i = 0; i < 300; i++) a.send(trinken); await sleep(300); assert.ok(!a.closed);
  const again = await join(s.port, 'welt1234', 1, 'Ben'); await sleep(250); assert.equal(a.bye.t.includes('anderen Fenster'), true); assert.equal(again.s.p.length, 2);
  const money = again.s.s.money; await s.stop(); s = await up(); const c = await join(s.port, 'welt1234', 2, 'Anna', 9); assert.equal(c.hi.s.crew, 3, 'Größe bleibt'); assert.ok(c.hi.s.money >= money - .1, 'Stand nach Neustart da'); c.ws.close(); await s.stop();
});
test('Höchstens 16 Spieler, keine fremden Dateien, falsche Codes fliegen raus', async () => {
  const s = await up(); for (let i = 0; i < 16; i++) await join(s.port, 'vollewelt', i + 100, 'P' + i); await assert.rejects(join(s.port, 'vollewelt', 999, 'Zuviel')); await assert.rejects(join(s.port, '../../etc', 1, 'x'));
  const get = async p => (await fetch(`http://localhost:${s.port}${p}`)).status; assert.equal(await get('/'), 200); assert.equal(await get('/vendor/three.module.min.js'), 200); assert.equal(await get('/sounds/slurp.mp3'), 200); assert.equal(await get('/..%2fserver.js'), 404); assert.equal(await get('/%2e%2e/package.json'), 404); assert.equal(await get('/%zz'), 400); await s.stop();
});
test('Alte Spielstände werden zur Seite gelegt, die Welt beginnt neu', async () => { fs.writeFileSync(path.join(dir, 'altewelt.json'), JSON.stringify({ last: 1, money: 99 })); const s = await up(), a = await join(s.port, 'altewelt', 1, 'Ben', 99); assert.equal(a.hi.s.money, 0); assert.equal(a.hi.s.crew, 1); assert.ok(fs.existsSync(path.join(dir, 'altewelt.alt'))); await s.stop(); });
