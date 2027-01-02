// Mehrspieler-Server: liefert das Spiel aus und führt pro Link eine eigene Welt.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { World, holds } from './public/sim.js'; import { MAX_CREW } from './public/globe.js';
const ROOT = path.join(import.meta.dirname, 'public'), DATA = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(import.meta.dirname, 'data');
const PORT = process.env.PORT ?? 3000, MAX_PLAYERS = 16, MAX_WORLDS = +(process.env.MAX_WORLDS || 200);
fs.mkdirSync(DATA, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg' };

// Kennung dieser Version. Offene Tabs merken daran, dass es ein Update gab, und laden sich neu
const BUILD_ID = (() => { const h = crypto.createHash('sha1'); for (const f of fs.readdirSync(ROOT).sort()) if (TYPES[path.extname(f)]) h.update(fs.readFileSync(path.join(ROOT, f))); return h.digest('hex').slice(0, 10); })();

const packed = new Map(); // gepackte Dateien, einmal je Serverstart
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (p === '/health') { r.end('ok'); return; }
  if (p === '/welt') { // Startbild fragt: Gibt es diese Welt schon, und für wie viele Leute?
    const id = new URL(q.url, 'http://x').searchParams.get('w') || ''; let w = null; if (/^[a-z0-9]{6,24}$/.test(id)) { w = rooms.get(id)?.w; if (!w) try { const s = load(id); if (s) w = new World({ ...s, last: Date.now() }); } catch {} }
    r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(w ? { crew: w.crew, share: w.share, size: w.size } : null)); return;
  }
  const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT + path.sep) || !TYPES[path.extname(f)]) { r.writeHead(404).end('Nicht gefunden'); return; }
  const out = d => { const gz = /\bgzip\b/.test(q.headers['accept-encoding'] || ''); r.writeHead(200, { 'content-type': TYPES[path.extname(f)], 'cache-control': 'no-cache', vary: 'accept-encoding', 'x-content-type-options': 'nosniff', ...(gz && { 'content-encoding': 'gzip' }) }).end(gz ? d : zlib.gunzipSync(d)); };
  if (packed.has(f)) { out(packed.get(f)); return; }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404).end('Nicht gefunden'); return; }
    if (p === '/' || p === '/index.html') d = d.toString().replace('<!--ONLINE-->', '<script>window.ONLINE=true;window.BUILD_ID="' + BUILD_ID + '"</script>');
    d = zlib.gzipSync(d); packed.set(f, d); out(d);
  });
});

const rooms = new Map(); // Code -> { w, c: Map(ws -> Spieler), v }
const file = id => path.join(DATA, id + '.json');
function store(id, r) { const f = file(id); fs.writeFileSync(f + '.tmp', JSON.stringify(r.w.save())); fs.renameSync(f + '.tmp', f); }
// Spielstand lesen. Stände der alten, kleineren Kugel passen nicht mehr und werden zur Seite gelegt
function load(id) { if (!fs.existsSync(file(id))) return null; const s = JSON.parse(fs.readFileSync(file(id), 'utf8')); if ([3, 4, 5].includes(s.v)) return s; fs.renameSync(file(id), path.join(DATA, id + '.alt')); return null; }
function open(id, crew) {
  let r = rooms.get(id); if (r) return r;
  const old = load(id);
  if (rooms.size >= MAX_WORLDS || (!old && fs.readdirSync(DATA).length >= MAX_WORLDS * 20)) return null;
  const w = new World(old, Date.now(), Number.isInteger(crew) && crew > 0 && crew <= MAX_CREW ? crew : 1);
  r = { w, c: new Map(), v: -1, last: Date.now() }; rooms.set(id, r); return r;
}
const send = (ws, m) => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(m)); };
const toAll = (r, m) => { const s = JSON.stringify(m); for (const ws of r.c.keys()) if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(s); };

let nextId = 1;
const wss = new WebSocketServer({ server, maxPayload: 1024 });
wss.on('connection', ws => {
  let room, id, me, tokens = 60, t0 = Date.now();
  ws.on('error', () => {}); ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    const now = Date.now(); tokens = Math.min(60, tokens + (now - t0) * .04); t0 = now;
    if (--tokens < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (!me) {
      if (m.a !== 'join' || !/^[a-z0-9]{6,24}$/.test(m.w) || !/^[a-zA-Z0-9-]{16,64}$/.test(m.pid)) { ws.close(); return; }
      try { room = open(m.w, m.crew); } catch (e) { console.error('Welt nicht lesbar', m.w, e.message); send(ws, { k: 'bye', t: 'Diese Welt lässt sich gerade nicht laden.' }); ws.close(); return; }
      if (!room) { send(ws, { k: 'bye', t: 'Der Server ist voll.' }); ws.close(); return; }
      for (const [o, p] of room.c) if (p.pid === m.pid) { send(o, { k: 'bye', t: 'Du spielst in einem anderen Fenster weiter.' }); room.c.delete(o); o.close(); }
      if (room.c.size >= MAX_PLAYERS) { send(ws, { k: 'bye', t: 'Diese Welt ist voll (16 Spieler).' }); ws.close(); room = null; return; }
      id = m.w; me = { id: nextId++, pid: m.pid, name: String(m.name ?? '').replace(/[\p{C}]/gu, '').trim().slice(0, 16) || 'Gast' };
      if (!room.c.size) { room.last = Date.now(); }
      room.w.players.set(me.pid, {}); room.c.set(ws, me);
      if (room.w.dirty) room.w.solve();
      send(ws, { k: 'hi', build: BUILD_ID, id: me.id, g: room.w.me(me.pid), s: room.w.state(), l: room.w.layout() });
      toAll(room, { k: 'e', e: [{ k: 'join', who: me.name }] });
      return;
    }
    const err = room.w.act(me.pid, m, me.name);
    if (err) send(ws, { k: 'no', t: err });
  });
  ws.on('close', () => {
    if (!room || room.c.get(ws) !== me) return;
    room.c.delete(ws);
    if (![...room.c.values()].some(p => p.pid === me.pid)) room.w.players.delete(me.pid);
    if (!room.c.size) { room.w.last = Date.now(); store(id, room); rooms.delete(id); } // niemand mehr da: die Welt steht still, bis wieder jemand kommt
  });
});
let n = 0;
setInterval(() => {
  n++; const now = Date.now();
  for (const [id, r] of rooms) {
    const w = r.w; w.tick(Math.min(2, (now - r.last) / 1000)); r.last = w.last = now;
    if (w.dirty) w.solve();
    if (w.version !== r.v) { r.v = w.version; toAll(r, { k: 'l', l: w.layout() }); }
    if (w.events.length) { toAll(r, { k: 'e', e: w.events.splice(0) }); }
    for (const [ws, p] of r.c) { const g = w.me(p.pid), k = JSON.stringify(g); if (k !== p.g) { p.g = k; send(ws, { k: 'g', g }); } }
    toAll(r, { k: 's', s: w.state(), p: [...r.c.values()].map(p => { const a = w.players.get(p.pid) || {}, g = w.me(p.pid); return [p.id, p.name, a.p || null, a.f || null, g.straw, a.use || 0, g.mouth, +Math.min(1, g.m / holds(g)).toFixed(2), g.pail]; }) });
    if (n % 100 === 0) try { store(id, r); } catch (e) { console.error('Speichern fehlgeschlagen', id, e.message); }
  }
}, 100);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 30000); // abgerissene Verbindungen aufräumen
const stop = () => { for (const [id, r] of rooms) store(id, r); process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
server.listen(PORT, () => console.log('Ozean läuft auf Port ' + server.address().port));
