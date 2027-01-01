// Grobe Tempoprüfung: echter Ozean, aber Rohre und Laufwege nur als Zeitaufwand. Kauft, was sich am schnellsten lohnt.
import { World, BUILD, UP, GEAR, STRAWS, MOUTHS, PAILS, VALUE, TOTAL, SCOOP, DUMP } from '../public/sim.js'; import { START, CELLS, NB, dist } from '../public/globe.js';
const ord = Array.from({ length: CELLS }, (_, i) => i).sort((a, b) => dist(START, a) - dist(START, b));
class Bot extends World {
  rates() { const c = t => this.n[t], f = k => this.mult(k), L = c('pump') * BUILD.pump.rate * f('pump'), m = k => c(k) * BUILD[k].rate * f('mach'), a = Math.min(L, m('filter')), b = Math.min(a, m('desal')), d = Math.min(b, m('bottle')); return { litres: L, cash: L - a + (a - b) * VALUE.filter + (b - d) * VALUE.desal + d * VALUE.desal * VALUE.bottle }; }
  solve() { this.dirty = false; for (const b of this.b.values()) b.e = { q: BUILD.pump.rate * this.mult('pump') }; this.flow = this.rates(); }
}
export function play(players = 1, log = false) {
  const w = new Bot(null, 0, () => .5); w.finds = []; w.n = { pump: 0, filter: 0, desal: 0, bottle: 0 }; const g = Array.from({ length: players }, () => ({ straw: 0, mouth: 0, pail: 0 }));
  const hand = x => { const m = MOUTHS[x.mouth].v, p = PAILS[x.pail].v; return (m + p) / (m / STRAWS[x.straw].v + (p ? SCOOP : 0) + 7 + DUMP); };
  const total = () => (w.rates().cash + g.reduce((a, x) => a + hand(x), 0) * (busy > t ? .3 : 1)) * w.mult('price');
  let t = 0, busy = 0, last = 0, gap = 0, n = 0, moves = 0, front = 0, next = 0; const marks = {};
  while (!w.done && t < 6 * 3600) {
    const h = g.reduce((a, x) => a + hand(x), 0) * (busy > t ? .3 : 1); while (front < CELLS && !w.wet(ord[front])) front++;
    let l = h; for (let k = front; k < CELLS && l > 0; k++) l -= w.take(ord[k], l); w.money += h * w.mult('price'); w.earned += h * w.mult('price');
    w.tick(1); t++; for (const q of [90, 75, 50, 25]) if (!marks[q] && w.left < TOTAL * q / 100) marks[q] = Math.round(t / 60);
    if (busy > t || w.done) continue;
    const dry = [...w.b].filter(([i, b]) => w.nextWet(i, b) < 0); // trockene Pumpen auf einmal umsetzen
    if (dry.length > w.n.pump * .3) { for (const [i] of dry) { w.b.delete(i); let k = front; for (; k < CELLS; k++) if (w.wet(ord[k]) && !w.b.has(ord[k])) break; w.b.set(ord[Math.min(k, CELLS - 1)], { t: 'pump', d: 0 }); } w.dirty = true; moves++; busy = t + (20 + 4 * dry.length) / players; continue; }
    const base = total(), o = []; const opt = (name, cost, need, go, undo, sec) => { if (w.earned < need) return; go(); const d = total() - base; undo(); if (d > base * .002) o.push({ name, cost, go, sec, s: cost / d + Math.max(0, cost - w.money) / base }); };
    for (const x of g) for (const k in GEAR) { const q = GEAR[k][x[k] + 1]; if (q) opt(k, q.cost, 0, () => x[k]++, () => x[k]--, 3); }
    for (const k in w.n) opt(k, BUILD[k].cost * BUILD[k].grow ** w.n[k] + 40, BUILD[k].need, () => w.n[k]++, () => w.n[k]--, 20);
    opt('pump+', BUILD.pump.cost * BUILD.pump.grow ** w.n.pump + BUILD.filter.cost * BUILD.filter.grow ** w.n.filter, BUILD.filter.need, () => { w.n.pump++; w.n.filter++; }, () => { w.n.pump--; w.n.filter--; }, 40);
    for (const k of ['price', 'pump', 'mach']) if (w.up[k] < UP[k].max) opt(k, w.upCost(k) * (k === 'pump' ? 1.6 : 1), UP[k].need, () => w.up[k]++, () => w.up[k]--, 3);
    opt('beide', w.upCost('pump') * 1.6 + w.upCost('mach'), UP.mach.need, () => { w.up.pump++; w.up.mach++; }, () => { w.up.pump--; w.up.mach--; }, 6);
    if (w.up.hose < UP.hose.max && w.earned > UP.hose.need && w.money > w.upCost('hose') && moves > w.up.hose * 1.5) { w.money -= w.upCost('hose'); w.up.hose++; n++; busy = t + 3; continue; }
    o.sort((a, b) => a.s - b.s); const q = o[0];
    if (q && w.money >= q.cost) { w.money -= q.cost; q.go(); n++; while (w.b.size < w.n.pump) { let k = front; for (; k < CELLS; k++) if (w.wet(ord[k]) && !w.b.has(ord[k])) break; w.b.set(ord[k], { t: 'pump', d: 0 }); } w.dirty = true; busy = t + q.sec / players; gap = Math.max(gap, t - last); last = t; }
    if (log && t > next) { next = t + 240; console.log((t / 60).toFixed(0).padStart(4), q?.name, 'L/s', w.rates().litres.toFixed(0), 'hand', h.toFixed(1), '€/s', total().toFixed(0), 'übrig', (w.left / TOTAL * 100).toFixed(1), JSON.stringify(w.n), JSON.stringify(w.up), JSON.stringify(g[0]), 'Umzüge', moves); }
  }
  return `${players} Spieler: ${(t / 60).toFixed(0)} min | längste Pause ${(gap / 60).toFixed(1)} | Käufe ${n} | Umzüge ${moves} | übrig nach min ${JSON.stringify(marks)} ${JSON.stringify(w.up)} ${JSON.stringify(g[0])}`;
}
console.log(play(+process.argv[2] || 1, process.argv[3] === 'log'));
