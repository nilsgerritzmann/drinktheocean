// Spielregeln. Laufen unverändert auf dem Server (Mehrspieler) und im Browser (Solo).
import { globe, DEPTH, MAX_CREW } from './globe.js';

// ---------- Ausrüstung: kauft und trägt jeder selbst
export const STRAWS = [
  { name: 'Papierstrohhalm', v: .5, cost: 0 }, { name: 'Cocktailstrohhalm', v: .8, cost: 40 }, { name: 'XXL-Strohhalm', v: 1.3, cost: 220 },
  { name: 'Gartenschlauch', v: 2.1, cost: 1200 }, { name: 'Feuerwehrschlauch', v: 3.5, cost: 7000 }, { name: 'Kanalrohr', v: 6, cost: 40000 }, { name: 'Schwarzes Loch am Stiel', v: 11, cost: 250000 }];
export const MOUTHS = [
  { name: 'Normaler Mund', v: 2, cost: 0 }, { name: 'Dicke Backen', v: 3, cost: 25 }, { name: 'Hamsterbacken', v: 4.5, cost: 150 },
  { name: 'Pelikanschnabel', v: 7, cost: 900 }, { name: 'Kugelfischbacken', v: 11, cost: 5000 }, { name: 'Nilpferdmaul', v: 18, cost: 28000 }, { name: 'Walmaul', v: 30, cost: 160000 }];
export const PAILS = [
  { name: 'Kein Eimer', v: 0, cost: 0 }, { name: 'Sandeimer', v: 6, cost: 400 }, { name: 'Putzeimer', v: 11, cost: 2500 },
  { name: 'Regentonne auf Rädern', v: 20, cost: 15000 }, { name: 'Badewanne auf Rädern', v: 38, cost: 90000 }, { name: 'Tankanhänger', v: 75, cost: 500000 }];
export const GEAR = { straw: STRAWS, mouth: MOUTHS, pail: PAILS };
export const SKILL = { // jeder für sich, in kleinen Schritten
  size: { name: 'Mundgröße', info: '5 % mehr Platz im Mund', base: 10, grow: 1.18, max: 60 },
  suck: { name: 'Saugkraft', info: '5 % schneller trinken', base: 10, grow: 1.18, max: 60 },
  speed: { name: 'Tempo', info: '5 % schneller laufen und schwimmen', base: 20, grow: 1.3, max: 20 },
  carry: { name: 'Tragekraft', info: 'Ein voller Eimer bremst 5 % weniger', base: 100, grow: 1.3, max: 20 },
};
export const skill = (g, k) => k === 'speed' ? 1 + .05 * (g.sk.speed | 0) : k === 'carry' ? 1 - .05 * (g.sk.carry | 0) : 1.05 ** (g.sk[k] | 0); // carry: so viel Bremswirkung bleibt
export const holds = g => MOUTHS[g.mouth].v * skill(g, 'size');
export const SCOOP = 3, DUMP = .7, ARM = 9, DUMP_REACH = 6.5; // Sekunden für einen vollen Eimer, fürs Ausleeren; Meter

// ---------- Bauteile: liegen im Inventar dessen, der sie gekauft oder abgebaut hat. at: ab so viel Prozent leerem Ozean
export const BUILD = {
  pipe:    { name: 'Rohr', cost: 6, grow: 1, at: 2, pack: 10, info: 'Leitet Wasser weiter' },
  pump:    { name: 'Pumpe', cost: 400, grow: 1.15, at: 2, rate: .5, pack: 1, info: 'Saugt Wasser aus der Nähe an' },
  station: { name: 'Ausleerstation', cost: 1200, grow: 1.5, at: 4, pack: 1, info: 'Kauft Wasser, aus Mund, Eimer, Rohr oder Band' },
  filter:  { name: 'Sandfilter', cost: 500, grow: 1.15, at: 10, rate: 1.5, pack: 1, from: 1, value: 1.2, info: 'Macht Meerwasser 1,20 € wert' },
  desal:   { name: 'Entsalzer', cost: 3000, grow: 1.15, at: 25, rate: 2.5, pack: 1, from: 1.2, value: 1.5, info: 'Macht gefiltertes Wasser 1,50 € wert' },
  fizz:    { name: 'Sprudler', cost: 12000, grow: 1.15, at: 40, rate: 4, pack: 1, from: 1.5, value: 1.8, info: 'Macht entsalztes Wasser 1,80 € wert' },
  lemo:    { name: 'Limo-Mixer', cost: 30000, grow: 1.15, at: 55, rate: 5, pack: 1, from: 1.8, value: 2.2, info: 'Macht Sprudel 2,20 € wert' },
  bottle:  { name: 'Abfüller', cost: 80000, grow: 1.15, at: 70, rate: 6, pack: 1, times: 3 / 2.2, info: 'Limo in Flaschen ist 3 € wert' },
  belt:    { name: 'Fließband', cost: 120, grow: 1, at: 70, pack: 10, info: 'Bringt Flaschen vom Abfüller zur Station' },
};
export const UP = { // gilt für alle
  price: { name: 'Mehr Geld pro Liter', info: '5 % vom Grundpreis mehr', base: 60, grow: 1.15, max: 80, at: 0 },
  pump:  { name: 'Stärkere Pumpen', info: 'Pumpen fördern 5 % mehr', base: 600, grow: 1.15, max: 120, at: 3, f: 1.05 },
  hose:  { name: 'Längere Saugschläuche', info: 'Pumpen reichen 2 m weiter', base: 400, grow: 1.25, max: 30, at: 3 },
  pipe:  { name: 'Dickere Rohre', info: 'Jedes Rohrnetz schafft 10 % mehr', base: 400, grow: 1.2, max: 60, at: 5, f: 1.1 },
  mach:  { name: 'Schnellere Maschinen', info: 'Filter, Mixer, Abfüller und Bänder schaffen 5 % mehr', base: 600, grow: 1.15, max: 120, at: 12, f: 1.05 },
};
export const ZONES = [[0, 'Startinsel'], [5, 'Sandbänke'], [15, 'Korallenriff'], [30, 'Schiffswracks'], [50, 'Versunkene Stadt'], [75, 'Tiefsee'], [95, 'Tiefster Graben']];
export const PIPE_CAP = 8, BELT_CAP = 40, HOSE = 14;

// ---------- Ozean: ein einziger Wasserstand. Je mehr Leute, desto mehr Wasser. Eingestellt mit test/bot.mjs auf rund 10 Stunden
const LITRES = [[1, 8.5e6], [2, 10.8e6], [4, 14e6], [8, 19.6e6], [16, 30.4e6]], CURVE = .33, EASE = 400;
export const total = crew => { let k = 0; while (k < 3 && crew > LITRES[k + 1][0]) k++; const [a, A] = LITRES[k], [b, B] = LITRES[k + 1]; return Math.round(A * (B / A) ** (Math.log(crew / a) / Math.log(b / a)) / 1000) * 1000; };
// Anteil des leeren Ozeans (0 bis 1). Anfangs sinkt der Spiegel pro Liter schneller, damit von Anfang an Land auftaucht
export const drainedShare = (d, all) => ((d + EASE) ** CURVE - EASE ** CURVE) / ((all + EASE) ** CURVE - EASE ** CURVE);

export const stepCost = (k, n) => n < k.max ? Math.round(k.base * k.grow ** n) : Infinity; // Preis der nächsten Stufe
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec = (v, hi) => Array.isArray(v) && v.length === 3 && v.every(n => num(n, -hi, hi));

export class World {
  constructor(save, now = Date.now(), crew = 1) {
    this.crew = save?.crew || Math.max(1, Math.min(MAX_CREW, Math.round(crew) || 1)); this.g = globe(this.crew); this.all = total(this.crew);
    Object.assign(this, { money: 0, earned: 0, time: 0, drained: 0, done: false, last: now, away: null, up: { price: 0, pump: 0, hose: 0, pipe: 0, mach: 0 }, gear: {} });
    this.b = new Map(); this.players = new Map(); this.dirty = true; this.version = 0; this.events = []; this.flow = { litres: 0, cash: 0 };
    if (save) {
      for (const k of ['money', 'earned', 'time', 'drained', 'done', 'last']) this[k] = save[k];
      Object.assign(this.up, save.up); for (const k in save.gear) this.gear[k] = { ...save.gear[k], sk: { ...save.gear[k].sk }, inv: { ...save.gear[k].inv } };
      for (const [i, t, d] of save.b) if (BUILD[t]) this.b.set(i, { t, d });
    }
    this.sink(0); if (save) this.catchUp(now);
  }
  get left() { return this.all - this.drained; }
  mult(k) { return k === 'price' ? 1 + .05 * this.up.price : UP[k].f ** this.up[k]; }
  me(pid) { return this.gear[pid] ??= { straw: 0, mouth: 0, pail: 0, m: 0, p: 0, sk: {}, inv: {} }; }
  count(t) { let n = 0; for (const b of this.b.values()) if (b.t === t) n++; for (const k in this.gear) n += this.gear[k].inv[t] | 0; return n; }
  cost(t, n = this.count(t)) { return Math.round(BUILD[t].cost * BUILD[t].grow ** (BUILD[t].grow > 1 ? n : 0)); }
  get reach() { return HOSE + 2 * this.up.hose; }
  open(at) { return this.share * 100 >= at; }

  // ---------- Wasser
  sink(l) { // nimmt Liter aus dem Ozean und senkt den Spiegel, überall gleich
    const t = Math.max(0, Math.min(l, this.left)), old = this.share * 100; this.drained += t; if (this.left < .5) this.drained = this.all;
    this.share = Math.min(1, drainedShare(this.drained, this.all)); this.level = this.left > 0 ? -(DEPTH - .02) * this.share : -DEPTH; // die letzte Pfütze bleibt bis zum letzten Liter nass
    if (t > 0) { const now = this.share * 100; for (const k in BUILD) if (old < BUILD[k].at && now >= BUILD[k].at) this.events.push({ k: 'open', n: BUILD[k].name }); for (const [at, n] of ZONES) if (old < at && now >= at) this.events.push({ k: 'zone', n }); }
    return t;
  }
  wet(i) { return this.g.H[i] < this.level - .01; }
  nextWet(i, b = {}) { // nächstes nasses Feld in Reichweite einer Pumpe, sonst -1. Merkt sich das Ergebnis, weil der Spiegel nur sinkt
    if (b.to >= 0 && this.wet(b.to)) return b.to; if (b.dry === this.reach) return -1;
    const { NB, dist } = this.g, seen = new Set([i]), far = this.reach; let ring = [i], best = -1, bd = Infinity, extra = 0;
    while (ring.length && extra < 3) { const next = []; for (const c of ring) { const d = dist(i, c); if (d > far) continue; if (d < bd && this.wet(c)) { bd = d; best = c; } for (let s = 0; s < 4; s++) { const j = NB[c * 4 + s]; if (!seen.has(j)) { seen.add(j); next.push(j); } } } if (best >= 0) extra++; ring = next; }
    b.to = best; b.dry = best < 0 ? far : 0; return best;
  }

  // ---------- Wasserfluss. Gerechnet wird mit Mengen pro Sekunde, nicht mit einzelnen Tropfen.
  solve() {
    this.dirty = false; this.version++;
    const { NB, BACK } = this.g, par = new Map(), find = k => { let p = k; while (par.get(p) !== p) p = par.get(p); par.set(k, p); return p; };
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
        e.cap = e.wet ? BUILD.pump.rate * this.mult('pump') : 0; e.v = 1;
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
      else e.s = BUILD[e.b.t].from && e.v < BUILD[e.b.t].from * .97 ? 'dirty' : q > e.cap * .97 ? 'full' : 'ok';
    }
    this.flow = { litres, cash };
  }
  outValue(e) { // Wert pro Liter hinter einer Maschine. Ohne die nötige Vorstufe ändert sie nichts
    const b = BUILD[e.b.t]; if (e.b.t === 'pump') return 1; if (e.b.t === 'bottle') return e.v * b.times;
    return e.v >= b.from * .97 ? Math.max(e.v, b.value) : e.v;
  }
  isSink(j) { return this.g.isOffice(j) || this.b.get(j)?.t === 'station'; }
  beltNext(i) { // Ziel eines Bandes: Feldindex, 'office' oder null
    const { NB, BACK } = this.g, d = this.b.get(i).d, j = NB[i * 4 + d]; if (this.isSink(j)) return 'office';
    const n = this.b.get(j); return n && n.t === 'belt' && n.d !== BACK[i * 4 + d] ? j : null;
  }
  beltPath(i, d) {
    const { NB, BACK } = this.g; let k = NB[i * 4 + d]; if (this.isSink(k)) return [];
    const first = this.b.get(k), path = [], seen = new Set();
    if (!first || first.t !== 'belt' || first.d === BACK[i * 4 + d]) return null;
    while (k !== 'office') { if (k == null || seen.has(k)) return null; seen.add(k); path.push(k); k = this.beltNext(k); }
    return path;
  }

  // ---------- Zeit
  nearStation(c) { const { dist, OFFICE } = this.g; if (dist(c, OFFICE) < DUMP_REACH) return true; for (const [i, b] of this.b) if (b.t === 'station' && dist(c, i) < DUMP_REACH - 2) return true; return false; }
  tick(dt) {
    if (this.dirty) this.solve();
    if (this.done) return;
    this.time += dt; const price = this.mult('price'); let cash = 0;
    for (const [pid, p] of this.players) {
      const g = this.me(pid), c = p.c ?? this.g.START;
      if ((g.m > 0 || g.p > 0) && this.nearStation(c)) { // ausleeren
        for (const [k, cap] of [['m', holds(g)], ['p', PAILS[g.pail].v]]) { const o = Math.min(g[k], cap / DUMP * dt); g[k] -= o; if (g[k] < 1e-6) g[k] = 0; cash += o * price; }
      } else if (p.use && p.t >= 0 && this.wet(p.t) && this.g.dist(c, p.t) < ARM) {
        if (p.use === 1) g.m += this.sink(Math.min(STRAWS[g.straw].v * skill(g, 'suck') * dt, holds(g) - g.m));
        else g.p += this.sink(Math.min(PAILS[g.pail].v / SCOOP * dt, PAILS[g.pail].v - g.p));
      }
    }
    if (this.flow.litres > 0) { const want = this.flow.litres * dt, got = this.sink(want); cash += this.flow.cash * dt * got / want * price; for (const b of this.b.values()) if (b.t === 'pump' && b.to >= 0 && !this.wet(b.to)) { this.dirty = true; break; } }
    this.money += cash; this.earned += cash;
    if (this.left <= 0) { this.done = true; this.dirty = true; this.events.push({ k: 'done' }); }
  }
  // Niemand da: Die Anlage läuft weiter, bis ihre Pumpen trockenfallen
  catchUp(now) {
    const sec = (now - this.last) / 1000; this.last = now; if (!(sec > 5)) return;
    const m = this.money, l = this.left; let rest = sec;
    while (rest > 0 && !this.done) { if (this.dirty) this.solve(); if (!this.flow.litres) break; const dt = Math.min(rest, Math.max(1, sec / 400)); this.tick(dt); rest -= dt; }
    this.events = []; if (sec > 60 && this.left < l) this.away = { sec: Math.round(sec), money: this.money - m, litres: l - this.left };
  }

  // ---------- Aktionen. Eingaben gelten als nicht vertrauenswürdig.
  act(pid, m, who = '') {
    if (!m || typeof m !== 'object') return 'Ungültig';
    const p = this.players.get(pid), g = this.me(pid), { R, CELLS, cellAt } = this.g, cell = v => Number.isInteger(v) && v >= 0 && v < CELLS;
    const pay = (c, n) => { if (c === Infinity) return 'Mehr geht nicht'; if (this.money < c) return 'Zu teuer'; this.money -= c; if (n) this.events.push({ k: 'buy', who, n }); return ''; };
    if (m.a === 'pos') {
      if (p && vec(m.p, R + 60) && vec(m.f, 1.01) && Math.hypot(...m.p) > R - DEPTH - 5 && [0, 1, 2].includes(m.u) && (m.t === -1 || cell(m.t))) Object.assign(p, { p: m.p, f: m.f, use: m.u, t: m.t, c: cellAt(...m.p) });
      return '';
    }
    if (m.a === 'gear') {
      if (!Object.hasOwn(GEAR, m.id)) return 'Ungültig'; const t = GEAR[m.id][g[m.id] + 1]; if (!t) return 'Mehr geht nicht';
      const e = pay(t.cost, t.name); if (!e) g[m.id]++; return e;
    }
    if (m.a === 'skill') {
      if (!Object.hasOwn(SKILL, m.id)) return 'Ungültig'; const e = pay(stepCost(SKILL[m.id], g.sk[m.id] | 0)); if (!e) g.sk[m.id] = (g.sk[m.id] | 0) + 1; return e;
    }
    if (m.a === 'up') {
      if (!Object.hasOwn(UP, m.id) || !this.open(UP[m.id].at)) return 'Noch nicht freigeschaltet';
      const e = pay(stepCost(UP[m.id], this.up[m.id]), UP[m.id].name); if (!e) { this.up[m.id]++; this.dirty = true; } return e;
    }
    if (m.a === 'part') { // Bauteile kaufen
      if (!Object.hasOwn(BUILD, m.t) || !this.open(BUILD[m.t].at)) return 'Noch nicht freigeschaltet';
      const n = BUILD[m.t].pack, e = pay(this.cost(m.t) * n); if (!e) g.inv[m.t] = (g.inv[m.t] | 0) + n; return e;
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
    if (this.g.isOffice(i)) return 'Hier steht schon die Ausleerstation'; if (this.b.has(i)) return 'Feld ist belegt'; if (this.wet(i)) return 'Noch unter Wasser';
    if (!(this.me(pid).inv[t] > 0)) return `Nichts mehr im Inventar. Drück E und kauf: ${BUILD[t].name}`;
    if (t === 'pump' && this.nextWet(i) < 0) return 'Kein Wasser in Reichweite';
    return '';
  }
  layout() { // alles, was der Client zum Zeichnen der Anlage braucht
    const r = v => Math.round(v * 100) / 100;
    return [...this.b].map(([i, b]) => b.t === 'station' ? [i, b.t, b.d, 0, 0, 'ok', 0] : b.t === 'pipe' ? [i, b.t, b.d, r(b.net.f), r(b.net.v), b.net.over ? 'pipecap' : 'ok', r(PIPE_CAP * this.mult('pipe'))]
      : b.t === 'belt' ? [i, b.t, b.d, r(b.load), r(b.v), this.beltNext(i) == null ? 'end' : 'ok', r(BELT_CAP * this.mult('mach'))]
      : [i, b.t, b.d, r(b.e.q), r(this.outValue(b.e)), b.e.s, r(b.t === 'pump' ? BUILD.pump.rate * this.mult('pump') : b.e.cap), b.to ?? -1]);
  }
  state() { return { crew: this.crew, money: this.money, earned: this.earned, left: this.left, share: this.share, level: this.level, time: this.time, done: this.done, up: this.up, cash: this.flow.cash * this.mult('price'), litres: this.flow.litres, n: Object.fromEntries(Object.keys(BUILD).map(t => [t, this.count(t)])) }; }
  save(now = Date.now()) { const { crew, money, earned, time, drained, done, up, gear } = this; return { v: 3, crew, last: now, money, earned, time, drained, done, up, gear, b: [...this.b].map(([i, b]) => [i, b.t, b.d]) }; }
}
