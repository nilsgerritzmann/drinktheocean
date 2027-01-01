// Spielregeln. Laufen unverändert auf dem Server (Mehrspieler) und im Browser (Solo).
import { CELLS, NB, BACK, DIR, CAP, TOTAL, H, LAND, START, OFFICE, R, isOffice, dist, cellAt } from './globe.js';
export { TOTAL };

// ---------- Ausrüstung: kauft und trägt jeder selbst
export const STRAWS = [
  { name: 'Papierstrohhalm', v: 1, cost: 0 }, { name: 'Cocktailstrohhalm', v: 2.5, cost: 15 }, { name: 'XXL-Strohhalm', v: 7, cost: 90 },
  { name: 'Gartenschlauch', v: 25, cost: 900 }, { name: 'Feuerwehrschlauch', v: 110, cost: 11000 }, { name: 'Kanalrohr', v: 600, cost: 160000 }, { name: 'Schwarzes Loch am Stiel', v: 4000, cost: 4e6 }];
export const MOUTHS = [
  { name: 'Normaler Mund', v: 2, cost: 0 }, { name: 'Dicke Backen', v: 4, cost: 8 }, { name: 'Hamsterbacken', v: 9, cost: 30 },
  { name: 'Pelikanschnabel', v: 22, cost: 120 }, { name: 'Kugelfischbacken', v: 70, cost: 900 }, { name: 'Nilpferdmaul', v: 300, cost: 8000 }, { name: 'Walmaul', v: 2500, cost: 100000 }];
export const PAILS = [
  { name: 'Kein Eimer', v: 0, cost: 0 }, { name: 'Sandeimer', v: 15, cost: 60 }, { name: 'Putzeimer', v: 50, cost: 500 },
  { name: 'Regentonne auf Rädern', v: 250, cost: 5000 }, { name: 'Badewanne auf Rädern', v: 1500, cost: 60000 }, { name: 'Tankanhänger', v: 12000, cost: 900000 }];
export const GEAR = { straw: STRAWS, mouth: MOUTHS, pail: PAILS };
export const SCOOP = 2.2, DUMP = .7, ARM = 9, DUMP_REACH = 6.5; // Sekunden für einen vollen Eimer, fürs Ausleeren; Meter

// ---------- Bauteile: liegen im Inventar dessen, der sie gekauft oder abgebaut hat. need: so viel muss die Crew verdient haben
export const BUILD = {
  pipe:    { name: 'Rohr', cost: 4, grow: 1, need: 90, pack: 10, info: 'Leitet Wasser weiter' },
  pump:    { name: 'Pumpe', cost: 90, grow: 1.3, need: 90, rate: 3, pack: 1, info: 'Saugt das Wasser ringsum ab' },
  filter:  { name: 'Filter', cost: 300, grow: 1.35, need: 350, rate: 6, pack: 1, info: 'Verdreifacht den Wert' },
  station: { name: 'Ausleerstation', cost: 900, grow: 2.2, need: 800, pack: 1, info: 'Kauft Wasser, aus Mund, Eimer, Rohr oder Band' },
  desal:   { name: 'Entsalzer', cost: 6000, grow: 1.4, need: 6000, rate: 6, pack: 1, info: 'Macht gefiltertes Wasser 8 € wert' },
  bottle:  { name: 'Abfüller', cost: 60000, grow: 1.4, need: 50000, rate: 6, pack: 1, info: 'Verdreifacht den Wert noch einmal' },
  belt:    { name: 'Fließband', cost: 40, grow: 1, need: 50000, pack: 10, info: 'Bringt Flaschen vom Abfüller zur Station' },
};
export const UP = { // gilt für alle
  price: { name: 'Besserer Preis', info: 'Jeder Liter bringt 30 % mehr', base: 120, grow: 3.8, max: 16, need: 60, f: 1.3 },
  pump:  { name: 'Stärkere Pumpen', info: 'Pumpen fördern 60 % mehr', base: 400, grow: 5.5, max: 12, need: 350, f: 1.6 },
  hose:  { name: 'Längere Saugschläuche', info: 'Pumpen erreichen 50 % weiter entferntes Wasser', base: 500, grow: 5, max: 8, need: 700, f: 1.5 },
  pipe:  { name: 'Dickere Rohre', info: 'Jedes Rohrnetz schafft 60 % mehr', base: 300, grow: 5, max: 12, need: 500, f: 1.6 },
  mach:  { name: 'Schnellere Maschinen', info: 'Filter, Entsalzer, Abfüller und Bänder schaffen 60 % mehr', base: 700, grow: 5.5, max: 12, need: 900, f: 1.6 },
};
export const PIPE_CAP = 12, BELT_CAP = 24, HOSE = 18;
export const VALUE = { raw: 1, filter: 3, desal: 8, bottle: 3 };
export const FINDS = ['Flaschenpost', 'Schatztruhe', 'Alter Stiefel', 'Goldener Anker', 'Perle', 'Taucherhelm', 'Krone', 'Toaster'];

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const cell = v => Number.isInteger(v) && v >= 0 && v < CELLS;
const vec = (v, hi) => Array.isArray(v) && v.length === 3 && v.every(n => num(n, -hi, hi));
const orders = new Map(); // Felder nach Entfernung sortiert, je Pumpenstandort
function order(i) {
  let o = orders.get(i); if (o) return o;
  const d = new Float32Array(CELLS); for (let j = 0; j < CELLS; j++) d[j] = dist(i, j);
  o = { c: Uint16Array.from({ length: CELLS }, (_, j) => j).sort((a, b) => d[a] - d[b]) }; o.d = Float32Array.from(o.c, j => d[j]);
  if (orders.size > 400) orders.delete(orders.keys().next().value); orders.set(i, o); return o;
}

export class World {
  constructor(save, now = Date.now(), rnd = Math.random) {
    Object.assign(this, { money: 0, earned: 0, time: 0, done: false, last: now, away: null, up: { price: 0, pump: 0, hose: 0, pipe: 0, mach: 0 }, gear: {} });
    this.w = Float64Array.from(CAP); this.b = new Map(); this.players = new Map();
    this.changed = new Set(); this.dirty = true; this.version = 0; this.events = []; this.flow = { litres: 0, cash: 0 };
    if (save) {
      for (const k of ['money', 'earned', 'time', 'done', 'last', 'finds']) this[k] = save[k];
      Object.assign(this.up, save.up); for (const k in save.gear) this.gear[k] = { ...save.gear[k], inv: { ...save.gear[k].inv } };
      for (const [i, t, d] of save.b) if (BUILD[t]) this.b.set(i, { t, d });
      for (let i = 0; i < CELLS; i++) if (save.dry[i] === '1') this.w[i] = 0; for (const [i, v] of save.part) this.w[i] = v;
    } else {
      this.finds = []; const near = order(START); // Fundstücke: nah an der Insel dichter, damit es früh etwas zu entdecken gibt
      for (let n = 0; n < 70; n++) { const k = Math.floor((n < 14 ? .03 + rnd() * .1 : .1 + rnd() * .9) * CELLS) % CELLS, i = near.c[k]; if (CAP[i] > 0 && !this.finds.some(f => f[0] === i)) this.finds.push([i, n % FINDS.length, 0]); }
    }
    this.left = this.w.reduce((a, b) => a + b, 0);
    if (save) this.catchUp(now);
  }
  mult(k) { return UP[k].f ** this.up[k]; }
  me(pid) { return this.gear[pid] ??= { straw: 0, mouth: 0, pail: 0, m: 0, p: 0, inv: {} }; }
  count(t) { let n = 0; for (const b of this.b.values()) if (b.t === t) n++; for (const k in this.gear) n += this.gear[k].inv[t] | 0; return n; }
  cost(t, n = this.count(t)) { return Math.round(BUILD[t].cost * BUILD[t].grow ** (BUILD[t].grow > 1 ? n : 0)); }
  upCost(k) { return this.up[k] < UP[k].max ? Math.round(UP[k].base * UP[k].grow ** this.up[k]) : Infinity; }
  get reach() { return Math.min(HOSE * this.mult('hose'), 999); }
  wet(i) { return this.w[i] > 0; }

  // ---------- Wasser
  take(i, l) { const t = Math.min(l, this.w[i]); if (t > 0) { this.w[i] -= t; if (this.w[i] < 1e-6) this.w[i] = 0; this.left -= t; this.changed.add(i); } return t; }
  nextWet(i, b) { // nächstes nasses Feld in Reichweite einer Pumpe, sonst -1
    const o = order(i); let p = b.ptr || 0; while (p < CELLS && this.w[o.c[p]] <= 0) p++; b.ptr = p;
    return p < CELLS && o.d[p] <= this.reach ? o.c[p] : -1;
  }
  suck(i, b, l) { let got = 0; for (let n = 0; n < 400 && l - got > 1e-9; n++) { const j = this.nextWet(i, b); if (j < 0) { this.dirty = true; break; } got += this.take(j, l - got); } return got; }
  sip(i, l) { // Strohhalm und Eimer: erst das anvisierte Feld, dann die direkt daneben
    let got = this.take(i, l), ring = [i]; const seen = new Set(ring);
    for (let r = 0; r < 2 && l - got > 1e-9; r++) { const next = []; for (const c of ring) for (let s = 0; s < 4; s++) { const j = NB[c * 4 + s]; if (!seen.has(j)) { seen.add(j); next.push(j); got += this.take(j, l - got); } } ring = next; }
    return got;
  }

  // ---------- Wasserfluss. Gerechnet wird mit Mengen pro Sekunde, nicht mit einzelnen Tropfen.
  solve() {
    this.dirty = false; this.version++;
    const par = new Map(), find = k => { let p = k; while (par.get(p) !== p) p = par.get(p); par.set(k, p); return p; };
    const port = (i, side) => { // Anschluss von Gebäude i auf der Seite side
      const b = this.b.get(i); if (!b) return null;
      if (b.t === 'pipe' || b.t === 'pump') return 'n' + i;
      if (b.t === 'belt' || b.t === 'station') return null;
      if (side === (b.d + 2) % 4) return 'i' + i;
      if (side === b.d && b.t !== 'bottle') return 'o' + i;
      return null;
    };
    for (const [i, b] of this.b) for (const k of ['n', 'i', 'o']) par.set(k + i, k + i);
    const toOffice = new Set();
    for (const i of this.b.keys()) {
      for (let s = 0; s < 4; s++) {
        const p = port(i, s); if (!p) continue;
        const j = NB[i * 4 + s];
        if (this.isSink(j)) { toOffice.add(p); continue; }
        const q = port(j, BACK[i * 4 + s]); if (q) par.set(find(p), find(q));
      }
    }
    const nets = new Map();
    const net = k => { const r = find(k); let n = nets.get(r); if (!n) nets.set(r, n = { src: [], sink: [], office: false, pipe: false, f: 0, v: 0 }); return n; };
    const mach = [], M = this.mult('mach');
    for (const [i, b] of this.b) {
      const e = { i, b, lim: 1, in: 0, v: 0, cap: 0, out: null, s: '' };
      if (b.t === 'station') continue;
      if (b.t === 'pipe') { net('n' + i).pipe = true; b.net = net('n' + i); continue; }
      if (b.t === 'belt') { b.load = 0; b.v = 0; continue; }
      b.e = e;
      if (b.t === 'pump') {
        e.wet = this.nextWet(i, b) >= 0;
        e.cap = e.wet ? BUILD.pump.rate * this.mult('pump') : 0; e.v = VALUE.raw;
        e.out = net('n' + i); e.out.src.push(e);
      } else {
        e.cap = BUILD[b.t].rate * M; e.inNet = net('i' + i); e.inNet.sink.push(e);
        if (b.t !== 'bottle') { e.out = net('o' + i); e.out.src.push(e); }
        else e.path = this.beltPath(i, b.d);
      }
      mach.push(e);
    }
    for (const p of toOffice) net(p).office = true;
    const pipeCap = PIPE_CAP * this.mult('pipe'), beltCap = BELT_CAP * M;
    const amount = e => (e.b.t === 'pump' ? e.cap : e.in) * (e.b.t === 'pump' ? e.lim : 1);
    let litres = 0, cash = 0;
    for (let it = 0; it < 60; it++) {
      litres = cash = 0;
      for (const e of mach) { e.next = 0; }
      for (const b of this.b.values()) if (b.t === 'belt') { b.load = 0; b.v = 0; }
      let change = 0;
      for (const n of nets.values()) {
        let f = 0, val = 0;
        for (const e of n.src) { const q = amount(e); f += q; val += q * this.outValue(e); }
        n.v = f > 0 ? val / f : 0;
        let room = n.pipe ? Math.min(f, pipeCap) : f, took = 0;
        const want = n.sink.reduce((a, e) => a + e.cap * e.lim, 0), share = want > 0 ? Math.min(1, room / want) : 0;
        for (const e of n.sink) { e.next = e.cap * e.lim * share; e.v = n.v; took += e.next; }
        if (n.office) { const rest = room - took; took += rest; litres += rest; cash += rest * n.v; }
        n.f = took; n.over = f > pipeCap && n.pipe;
        if (f > 1e-9 && took < f * .999) for (const e of n.src) { const l = e.lim * Math.max(0, took / f); change = Math.max(change, e.lim - l); e.lim = l; }
      }
      for (const e of mach) if (e.b.t !== 'pump') { change = Math.max(change, Math.abs(e.in - e.next) / e.cap); e.in = e.next; }
      for (const e of mach) if (e.b.t === 'bottle') {
        if (!e.path) { if (e.lim) change = 1; e.lim = 0; e.in = 0; continue; }
        for (const k of e.path) { const b = this.b.get(k); b.v = (b.v * b.load + e.in * this.outValue(e)) / (b.load + e.in || 1); b.load += e.in; }
        litres += e.in; cash += e.in * this.outValue(e);
      }
      for (const e of mach) if (e.b.t === 'bottle' && e.path) {
        const top = Math.max(0, ...e.path.map(k => this.b.get(k).load));
        if (top > beltCap * 1.001) { e.lim *= beltCap / top; change = 1; }
      }
      if (change < .002 && it > 3) break;
    }
    for (const e of mach) {
      const q = amount(e); e.q = q;
      if (e.b.t === 'pump') e.s = !e.wet ? 'dry' : !e.out.pipe && !e.out.sink.length && !e.out.office ? 'nopipe' : q < e.cap * .01 ? 'blocked' : q < e.cap * .97 ? (e.out.over ? 'pipecap' : 'slow') : 'ok';
      else if (e.b.t === 'bottle' && !e.path) e.s = 'nobelt';
      else if (q < e.cap * .01) e.s = e.lim < .01 ? 'blocked' : 'noinput';
      else e.s = e.b.t === 'desal' && e.v < VALUE.filter * .97 ? 'dirty' : q > e.cap * .97 ? 'full' : 'ok';
    }
    this.flow = { litres, cash };
  }
  outValue(e) {
    if (e.b.t === 'pump') return VALUE.raw;
    if (e.b.t === 'filter') return Math.max(e.v, VALUE.filter);
    if (e.b.t === 'desal') return e.v >= VALUE.filter * .97 ? Math.max(e.v, VALUE.desal) : e.v;
    return e.v * VALUE.bottle;
  }
  isSink(j) { return isOffice(j) || this.b.get(j)?.t === 'station'; }
  beltNext(i) { // Ziel eines Bandes: Feldindex, 'office' oder null
    const d = this.b.get(i).d, j = NB[i * 4 + d]; if (this.isSink(j)) return 'office';
    const n = this.b.get(j); return n && n.t === 'belt' && n.d !== BACK[i * 4 + d] ? j : null;
  }
  beltPath(i, d) {
    let k = NB[i * 4 + d]; if (this.isSink(k)) return [];
    const first = this.b.get(k), path = [], seen = new Set();
    if (!first || first.t !== 'belt' || first.d === BACK[i * 4 + d]) return null;
    while (k !== 'office') { if (k == null || seen.has(k)) return null; seen.add(k); path.push(k); k = this.beltNext(k); }
    return path;
  }

  // ---------- Zeit
  nearStation(c) { if (dist(c, OFFICE) < DUMP_REACH) return true; for (const [i, b] of this.b) if (b.t === 'station' && dist(c, i) < DUMP_REACH - 2) return true; return false; }
  tick(dt) {
    if (this.dirty) this.solve();
    if (this.done) return;
    this.time += dt; const price = this.mult('price'); let cash = 0;
    for (const [pid, p] of this.players) {
      const g = this.me(pid), c = p.c ?? START; p.dump = false;
      if ((g.m > 0 || g.p > 0) && this.nearStation(c)) { // ausleeren
        for (const [k, cap] of [['m', MOUTHS[g.mouth].v], ['p', PAILS[g.pail].v]]) { const o = Math.min(g[k], cap / DUMP * dt); g[k] -= o; if (g[k] < 1e-6) g[k] = 0; cash += o * price; } p.dump = true;
      } else if (p.use && p.t >= 0 && dist(c, p.t) < ARM) {
        if (p.use === 1) { const l = Math.min(STRAWS[g.straw].v * dt, MOUTHS[g.mouth].v - g.m); if (l > 0) g.m += this.sip(p.t, l); }
        else { const l = Math.min(PAILS[g.pail].v / SCOOP * dt, PAILS[g.pail].v - g.p); if (l > 0) g.p += this.sip(p.t, l); }
      }
      for (const f of this.finds) if (!f[2] && f[0] === c && !this.wet(c)) { f[2] = 1; const v = Math.round(Math.max(20, this.earned * .04)); cash += v; this.events.push({ k: 'find', who: p.name, n: FINDS[f[1]], v, i: c }); }
    }
    if (this.flow.litres > 0) {
      let want = 0, got = 0; for (const [i, b] of this.b) if (b.t === 'pump' && b.e?.q > 0) { const q = b.e.q * dt; want += q; got += this.suck(i, b, q); }
      if (want > 0) cash += this.flow.cash * dt * got / want * price;
    }
    this.money += cash; this.earned += cash;
    if (this.left < .5) { for (let i = 0; i < CELLS; i++) if (this.w[i] > 0) { this.w[i] = 0; this.changed.add(i); } this.left = 0; this.done = true; this.dirty = true; this.events.push({ k: 'done' }); }
  }
  // Niemand da: Die Anlage läuft weiter, bis ihre Pumpen trockenfallen
  catchUp(now) {
    const sec = (now - this.last) / 1000; this.last = now; if (!(sec > 5)) return;
    const m = this.money, l = this.left; let rest = sec;
    for (let n = 0; n < 4000 && rest > 0 && !this.done; n++) { if (this.dirty) this.solve(); if (!this.flow.litres) break; const dt = Math.max(.5, Math.min(rest, rest / (400 - Math.min(n, 390)))); this.tick(dt); rest -= dt; }
    this.events = []; if (sec > 60 && this.left < l) this.away = { sec: Math.round(sec), money: this.money - m, litres: l - this.left };
  }

  // ---------- Aktionen. Eingaben gelten als nicht vertrauenswürdig.
  act(pid, m, who = '') {
    if (!m || typeof m !== 'object') return 'Ungültig';
    const p = this.players.get(pid), g = this.me(pid);
    if (m.a === 'pos') {
      if (p && vec(m.p, R + 60) && vec(m.f, 1.01) && Math.hypot(...m.p) > R - 15 && [0, 1, 2].includes(m.u) && (m.t === -1 || cell(m.t))) Object.assign(p, { p: m.p, f: m.f, u: m.u, use: m.u, t: m.t, c: cellAt(...m.p), name: who });
      return '';
    }
    if (m.a === 'gear') {
      if (!Object.hasOwn(GEAR, m.id)) return 'Ungültig';
      const t = GEAR[m.id][g[m.id] + 1]; if (!t) return 'Mehr geht nicht'; if (this.money < t.cost) return 'Zu teuer';
      this.money -= t.cost; g[m.id]++; this.events.push({ k: 'buy', who, n: t.name }); return '';
    }
    if (m.a === 'up') {
      if (!Object.hasOwn(UP, m.id) || this.earned < UP[m.id].need) return 'Noch nicht freigeschaltet';
      const c = this.upCost(m.id); if (this.money < c) return 'Zu teuer';
      this.money -= c; this.up[m.id]++; this.dirty = true; this.events.push({ k: 'buy', who, n: UP[m.id].name }); return '';
    }
    if (m.a === 'part') { // Bauteile kaufen
      if (!Object.hasOwn(BUILD, m.t) || this.earned < BUILD[m.t].need) return 'Noch nicht freigeschaltet';
      const n = BUILD[m.t].pack, c = this.cost(m.t) * n; if (this.money < c) return 'Zu teuer';
      this.money -= c; g.inv[m.t] = (g.inv[m.t] | 0) + n; return '';
    }
    if (m.a === 'sell') { // zurückgeben, zum vollen Preis
      if (!Object.hasOwn(BUILD, m.t) || !(g.inv[m.t] > 0)) return 'Davon hast du nichts';
      const n = Math.min(BUILD[m.t].pack, g.inv[m.t]); this.money += this.cost(m.t, this.count(m.t) - 1) * n; g.inv[m.t] -= n; return '';
    }
    if (m.a === 'build') {
      if (!Object.hasOwn(BUILD, m.t) || !cell(m.i) || ![0, 1, 2, 3].includes(m.d)) return 'Ungültig';
      const why = this.canBuild(m.t, m.i, pid); if (why) return why;
      g.inv[m.t]--; this.b.set(m.i, { t: m.t, d: m.d }); this.dirty = true; return '';
    }
    if (m.a === 'remove' || m.a === 'turn') {
      if (!cell(m.i)) return 'Ungültig'; const b = this.b.get(m.i); if (!b) return 'Hier steht nichts';
      if (m.a === 'remove') { this.b.delete(m.i); g.inv[b.t] = (g.inv[b.t] | 0) + 1; } else b.d = [0, 1, 2, 3].includes(m.d) ? m.d : (b.d + 1) % 4;
      this.dirty = true; return '';
    }
    return 'Ungültig';
  }
  canBuild(t, i, pid) {
    if (isOffice(i)) return 'Hier steht das Wasserbüro'; if (this.b.has(i)) return 'Feld ist belegt'; if (this.wet(i)) return 'Noch unter Wasser';
    if (!(this.me(pid).inv[t] > 0)) return `Nichts mehr im Inventar. Drück E und kauf: ${BUILD[t].name}`;
    if (t === 'pump' && this.nextWet(i, {}) < 0) return 'Kein Wasser in Reichweite';
    return '';
  }
  layout() { // alles, was der Client zum Zeichnen der Anlage braucht
    const r = v => Math.round(v * 100) / 100;
    return [...this.b].map(([i, b]) => b.t === 'station' ? [i, b.t, b.d, 0, 0, 'ok', 0] : b.t === 'pipe' ? [i, b.t, b.d, r(b.net.f), r(b.net.v), b.net.over ? 'pipecap' : 'ok', r(PIPE_CAP * this.mult('pipe'))]
      : b.t === 'belt' ? [i, b.t, b.d, r(b.load), r(b.v), this.beltNext(i) == null ? 'end' : 'ok', r(BELT_CAP * this.mult('mach'))]
      : [i, b.t, b.d, r(b.e.q), r(this.outValue(b.e)), b.e.s, r(b.t === 'pump' ? BUILD.pump.rate * this.mult('pump') : b.e.cap)]);
  }
  state() { return { money: this.money, earned: this.earned, left: this.left, time: this.time, done: this.done, up: this.up, cash: this.flow.cash * this.mult('price'), litres: this.flow.litres, n: Object.fromEntries(Object.keys(BUILD).map(t => [t, this.count(t)])) }; }
  water() { let s = ''; for (let i = 0; i < CELLS; i++) s += String.fromCharCode(40 + this.level(i)); return s; } // Füllstand je Feld, 0 bis 80
  level(i) { return CAP[i] ? Math.ceil(this.w[i] / CAP[i] * 80) : 0; }
  delta() { const o = []; for (const i of this.changed) o.push(i, this.level(i)); this.changed.clear(); return o; }
  save(now = Date.now()) {
    const { money, earned, time, done, up, gear, finds } = this, part = []; let dry = '';
    for (let i = 0; i < CELLS; i++) { dry += this.w[i] > 0 ? 0 : 1; if (this.w[i] > 0 && this.w[i] < CAP[i]) part.push([i, this.w[i]]); }
    return { v: 2, last: now, money, earned, time, done, up, gear, finds, dry, part, b: [...this.b].map(([i, b]) => [i, b.t, b.d]) };
  }
}
