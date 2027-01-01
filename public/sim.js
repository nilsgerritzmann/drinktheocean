// Spielregeln. Laufen unverändert auf dem Server (Mehrspieler) und im Browser (Solo).
export const N = 80, C = 2;               // Felder pro Seite, Meter pro Feld
export const TOTAL = 1e7;                 // Liter im Ozean
const MX = 40, MZ = 36;                   // Mitte des Beckens (in Feldern)
const RAD = [29, 25, 20.5, 16, 11, 6.5];  // Ränder der Terrassen
export const SHELF = [-1.6, -4, -8, -13, -19, -26];
export const LAND = .6;
const RAMP = [[30.6, LAND], [27, -1.6], [22.7, -4], [18.2, -8], [13.5, -13], [8.7, -19], [4, -26]];
export const SPAWN = { x: 81, z: 142 };
export const OFFICE = { x: 45, z: 70, w: 3 };   // linke obere Ecke, 3x3 Felder
export const idx = (x, z) => z * N + x;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// ---------- Gelände: Terrassen, damit man auf jeder Stufe gut bauen kann
export const H = new Float32Array(N * N);
for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
  const dx = x + .5 - MX, dz = z + .5 - MZ, a = Math.atan2(dz, dx);
  const r = Math.hypot(dx, dz) * (1 + .06 * Math.sin(3 * a + 1) + .04 * Math.sin(5 * a + 2) + .025 * Math.sin(9 * a));
  let h = LAND;
  for (let k = 0; k < RAD.length; k++) if (r < RAD[k]) h = SHELF[k];
  if (Math.abs(dx) < 2 && dz > 0 && r < RAMP[0][0]) {
    h = SHELF[5];
    for (let k = 0; k < RAMP.length - 1; k++) {
      const [r0, h0] = RAMP[k], [r1, h1] = RAMP[k + 1];
      if (r <= r0 && r >= r1) h = h0 + (h1 - h0) * (r0 - r) / (r0 - r1);
    }
  }
  const edge = Math.min(x, z, N - 1 - x, N - 1 - z);
  if (edge < 3) h = Math.max(h, LAND + (3 - edge) * 1.7);
  H[idx(x, z)] = h;
}
export const isOffice = (x, z) => x >= OFFICE.x && x < OFFICE.x + OFFICE.w && z >= OFFICE.z && z < OFFICE.z + OFFICE.w;
// Wassermenge bei gegebenem Pegel, auf TOTAL normiert
const DEPTHS = new Map(); for (const h of H) if (h < 0) DEPTHS.set(h, (DEPTHS.get(h) || 0) + 1);
const geo = y => { let v = 0; for (const [h, n] of DEPTHS) if (h < y) v += (y - h) * n; return v; };
const GEO0 = geo(0);
export const volumeAt = y => geo(y) / GEO0 * TOTAL;
export const SHELF_LEFT = SHELF.map(volumeAt); // Restwasser, wenn die Terrasse trockenfällt
export function levelFor(left) {
  if (left >= TOTAL) return 0; if (left <= 0) return SHELF[5];
  let lo = SHELF[5], hi = 0;
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (volumeAt(m) > left) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

// ---------- Katalog
export const TOOLS = [ // kauft jeder für sich
  { name: 'Papierstrohhalm', rate: .5, cost: 0 },
  { name: 'Cocktailstrohhalm', rate: 1.5, cost: 15 },
  { name: 'XXL-Strohhalm', rate: 4, cost: 90 },
  { name: 'Gartenschlauch', rate: 20, cost: 700 },
  { name: 'Feuerwehrschlauch', rate: 150, cost: 9000 },
  { name: 'Kanalrohr', rate: 1000, cost: 150000 },
  { name: 'Schwarzes Loch am Stiel', rate: 6000, cost: 4e6 },
];
export const BUILD = { // need: so viel muss die Crew insgesamt verdient haben
  pipe:   { name: 'Rohr', cost: 4, grow: 1, need: 40 },
  pump:   { name: 'Pumpe', cost: 60, grow: 1.3, need: 40, rate: 3 },
  filter: { name: 'Filter', cost: 250, grow: 1.35, need: 250, rate: 6 },
  desal:  { name: 'Entsalzer', cost: 6000, grow: 1.4, need: 6000, rate: 6 },
  bottle: { name: 'Abfüller', cost: 60000, grow: 1.4, need: 50000, rate: 6 },
  belt:   { name: 'Fließband', cost: 40, grow: 1, need: 50000 },
};
export const UP = { // gilt für alle
  price: { name: 'Besserer Preis', info: 'Jeder Liter bringt 30 % mehr', base: 120, grow: 3.8, max: 16, need: 60, f: 1.3 },
  pump:  { name: 'Stärkere Pumpen', info: 'Pumpen fördern 60 % mehr', base: 400, grow: 5.5, max: 12, need: 300, f: 1.6 },
  pipe:  { name: 'Dickere Rohre', info: 'Jedes Rohrnetz schafft 60 % mehr', base: 300, grow: 5, max: 12, need: 500, f: 1.6 },
  mach:  { name: 'Schnellere Maschinen', info: 'Filter, Entsalzer, Abfüller und Bänder schaffen 60 % mehr', base: 700, grow: 5.5, max: 12, need: 900, f: 1.6 },
};
export const PIPE_CAP = 12, BELT_CAP = 24, PUMP_REACH = 3;
export const VALUE = { raw: 1, filter: 3, desal: 8, bottle: 3 };

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const cell = v => Number.isInteger(v) && v >= 0 && v < N;

export class World {
  constructor(save, now = Date.now()) {
    Object.assign(this, { money: 0, earned: 0, left: TOTAL, time: 0, done: false, last: now, away: null,
      up: { price: 0, pump: 0, pipe: 0, mach: 0 }, tools: {} });
    this.b = new Map();        // Feldindex -> { t, d }
    this.players = new Map();  // pid -> { x, z, drink }
    this.dirty = true; this.version = 0; this.events = []; this.acc = 0;
    this.flow = { litres: 0, cash: 0 }; this.hand = 0;
    if (save) {
      for (const k of ['money', 'earned', 'left', 'time', 'done', 'last']) this[k] = save[k];
      Object.assign(this.up, save.up); this.tools = { ...save.tools };
      for (const [i, t, d] of save.b) if (BUILD[t]) this.b.set(i, { t, d });
    }
    this.level = levelFor(this.left);
    if (save) this.catchUp(now);
  }
  mult(k) { return UP[k].f ** this.up[k]; }
  count(t) { let n = 0; for (const b of this.b.values()) if (b.t === t) n++; return n; }
  cost(t) { return Math.round(BUILD[t].cost * BUILD[t].grow ** (BUILD[t].grow > 1 ? this.count(t) : 0)); }
  upCost(k) { return this.up[k] < UP[k].max ? Math.round(UP[k].base * UP[k].grow ** this.up[k]) : Infinity; }
  tool(pid) { return this.tools[pid] | 0; }
  wet(x, z) { return x >= 0 && z >= 0 && x < N && z < N && H[idx(x, z)] < this.level - .02; }
  waterNear(x, z, r) {
    for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) if (a * a + c * c <= r * r + 1 && this.wet(x + a, z + c)) return true;
    return false;
  }

  // ---------- Wasserfluss. Gerechnet wird mit Mengen pro Sekunde, nicht mit einzelnen Tropfen.
  solve() {
    this.dirty = false; this.version++;
    const par = new Map(), find = k => { let p = k; while (par.get(p) !== p) p = par.get(p); par.set(k, p); return p; };
    const port = (i, side) => { // Anschluss von Gebäude i auf der Seite side
      const b = this.b.get(i); if (!b) return null;
      if (b.t === 'pipe' || b.t === 'pump') return 'n' + i;
      if (b.t === 'belt') return null;
      if (side === (b.d + 2) % 4) return 'i' + i;
      if (side === b.d && b.t !== 'bottle') return 'o' + i;
      return null;
    };
    for (const [i, b] of this.b) for (const k of ['n', 'i', 'o']) par.set(k + i, k + i);
    const toOffice = new Set();
    for (const i of this.b.keys()) {
      const x = i % N, z = i / N | 0;
      for (let s = 0; s < 4; s++) {
        const p = port(i, s); if (!p) continue;
        const nx = x + DIRS[s][0], nz = z + DIRS[s][1];
        if (isOffice(nx, nz)) { toOffice.add(p); continue; }
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const q = port(idx(nx, nz), (s + 2) % 4);
        if (q) par.set(find(p), find(q));
      }
    }
    const nets = new Map();
    const net = k => { const r = find(k); let n = nets.get(r); if (!n) nets.set(r, n = { src: [], sink: [], office: false, pipe: false, f: 0, v: 0 }); return n; };
    const mach = [], M = this.mult('mach');
    for (const [i, b] of this.b) {
      const e = { i, b, lim: 1, in: 0, v: 0, cap: 0, out: null, s: '' };
      if (b.t === 'pipe') { net('n' + i).pipe = true; b.net = net('n' + i); continue; }
      if (b.t === 'belt') { b.load = 0; b.v = 0; continue; }
      b.e = e;
      if (b.t === 'pump') {
        e.wet = this.waterNear(i % N, i / N | 0, PUMP_REACH);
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
  beltNext(i) { // Ziel eines Bandes: Feldindex, 'office' oder null
    const b = this.b.get(i), x = i % N + DIRS[b.d][0], z = (i / N | 0) + DIRS[b.d][1];
    if (isOffice(x, z)) return 'office';
    const n = x >= 0 && z >= 0 && x < N && z < N ? this.b.get(idx(x, z)) : null;
    return n && n.t === 'belt' && n.d !== (b.d + 2) % 4 ? idx(x, z) : null;
  }
  beltPath(i, d) {
    const x = i % N + DIRS[d][0], z = (i / N | 0) + DIRS[d][1];
    if (isOffice(x, z)) return [];
    if (x < 0 || z < 0 || x >= N || z >= N) return null;
    let k = idx(x, z); const first = this.b.get(k), path = [];
    if (!first || first.t !== 'belt' || first.d === (d + 2) % 4) return null;
    while (k !== 'office') { if (k == null || path.includes(k)) return null; path.push(k); k = this.beltNext(k); }
    return path;
  }

  // ---------- Zeit
  drain(l) { const t = Math.min(l, this.left); this.left -= t; return t; }
  tick(dt) {
    if (this.dirty) this.solve();
    if (this.done) return;
    this.time += dt;
    const price = this.mult('price');
    let cash = 0, hand = 0;
    for (const [pid, p] of this.players) if (p.drink && this.waterNear(p.x / C | 0, p.z / C | 0, 2)) hand += this.drain(TOOLS[this.tool(pid)].rate * dt);
    cash += hand * price; this.hand = hand / dt;
    if (this.flow.litres > 0) { const want = this.flow.litres * dt, got = this.drain(want); cash += this.flow.cash * dt * got / want * price; }
    this.money += cash; this.earned += cash;
    this.acc += dt;
    if (this.acc >= 1 || this.left <= 0) {
      this.acc = 0; this.level = levelFor(this.left);
      for (const [i, b] of this.b) if (b.t === 'pump' && b.e && b.e.wet !== this.waterNear(i % N, i / N | 0, PUMP_REACH)) { this.dirty = true; break; }
    }
    if (this.left <= .5) { this.left = 0; this.level = SHELF[5]; this.done = true; this.dirty = true; this.events.push({ k: 'done' }); }
  }
  // Niemand da: Die Anlage läuft weiter, bis ihre Pumpen trockenfallen
  catchUp(now) {
    const sec = (now - this.last) / 1000; this.last = now;
    if (!(sec > 5)) return;
    const m = this.money, l = this.left, steps = Math.min(3000, Math.ceil(sec / 2));
    for (let i = 0; i < steps && !this.done; i++) this.tick(Math.max(sec / steps, .01));
    this.events = [];
    if (sec > 60 && this.left < l) this.away = { sec: Math.round(sec), money: this.money - m, litres: l - this.left };
  }

  // ---------- Aktionen. Eingaben gelten als nicht vertrauenswürdig.
  act(pid, m, who = '') {
    if (!m || typeof m !== 'object') return 'Ungültig';
    const p = this.players.get(pid);
    if (m.a === 'pos') {
      if (p && num(m.x, 0, N * C) && num(m.z, 0, N * C) && num(m.y, -60, 60) && num(m.r, -1e4, 1e4)) Object.assign(p, { x: m.x, y: m.y, z: m.z, r: m.r, drink: m.d === true });
      return '';
    }
    if (m.a === 'tool') {
      const t = TOOLS[this.tool(pid) + 1]; if (!t) return 'Mehr geht nicht';
      if (this.money < t.cost) return 'Zu teuer';
      this.money -= t.cost; this.tools[pid] = this.tool(pid) + 1; this.events.push({ k: 'tool', who, n: t.name }); return '';
    }
    if (m.a === 'up') {
      if (!Object.hasOwn(UP, m.id) || this.earned < UP[m.id].need) return 'Noch nicht freigeschaltet';
      const c = this.upCost(m.id); if (this.money < c) return 'Zu teuer';
      this.money -= c; this.up[m.id]++; this.dirty = true; this.events.push({ k: 'up', who, n: UP[m.id].name }); return '';
    }
    if (m.a === 'build') {
      if (!Object.hasOwn(BUILD, m.t) || !cell(m.x) || !cell(m.z) || ![0, 1, 2, 3].includes(m.d)) return 'Ungültig';
      const why = this.canBuild(m.t, m.x, m.z); if (why) return why;
      this.money -= this.cost(m.t); this.b.set(idx(m.x, m.z), { t: m.t, d: m.d }); this.dirty = true; return '';
    }
    if (m.a === 'remove') {
      if (!cell(m.x) || !cell(m.z)) return 'Ungültig';
      const b = this.b.get(idx(m.x, m.z)); if (!b) return 'Hier steht nichts';
      this.b.delete(idx(m.x, m.z)); this.money += this.cost(b.t); this.dirty = true; return '';
    }
    if (m.a === 'turn') {
      if (!cell(m.x) || !cell(m.z)) return 'Ungültig';
      const b = this.b.get(idx(m.x, m.z)); if (!b) return 'Hier steht nichts';
      b.d = [0, 1, 2, 3].includes(m.d) ? m.d : (b.d + 1) % 4; this.dirty = true; return '';
    }
    return 'Ungültig';
  }
  canBuild(t, x, z) {
    if (this.earned < BUILD[t].need) return 'Noch nicht freigeschaltet';
    if (isOffice(x, z)) return 'Hier steht das Wasserbüro';
    if (this.b.has(idx(x, z))) return 'Feld ist belegt';
    if (this.wet(x, z)) return 'Noch unter Wasser';
    if (H[idx(x, z)] > LAND + .1) return 'Hier ist es zu steil';
    if (t === 'pump' && !this.waterNear(x, z, PUMP_REACH)) return 'Zu weit weg vom Wasser';
    if (this.money < this.cost(t)) return 'Zu teuer';
    return '';
  }
  layout() { // alles, was der Client zum Zeichnen der Anlage braucht
    const r = v => Math.round(v * 100) / 100;
    return [...this.b].map(([i, b]) => b.t === 'pipe' ? [i, b.t, b.d, r(b.net.f), r(b.net.v), b.net.over ? 'pipecap' : 'ok', r(PIPE_CAP * this.mult('pipe'))]
      : b.t === 'belt' ? [i, b.t, b.d, r(b.load), r(b.v), this.beltNext(i) == null ? 'end' : 'ok', r(BELT_CAP * this.mult('mach'))]
      : [i, b.t, b.d, r(b.e.q), r(this.outValue(b.e)), b.e.s, r(b.t === 'pump' ? BUILD.pump.rate * this.mult('pump') : b.e.cap)]);
  }
  state() {
    return { money: this.money, earned: this.earned, left: this.left, level: this.level, time: this.time, done: this.done, up: this.up,
      cash: this.flow.cash * this.mult('price'), litres: this.flow.litres, hand: this.hand };
  }
  save(now = Date.now()) {
    const { money, earned, left, time, done, up, tools } = this;
    return { v: 1, last: now, money, earned, left, time, done, up, tools, b: [...this.b].map(([i, b]) => [i, b.t, b.d]) };
  }
}
