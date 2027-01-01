// Grobe Tempoprüfung ohne Geometrie: kauft immer das, was sich am schnellsten lohnt. Jeder Kauf kostet Handgriffe (Sekunden).
import { BUILD, UP, TOOLS, VALUE, TOTAL, SHELF_LEFT } from '../public/sim.js';
export function play(players = 1, log = false) {
  const s = { money: 0, earned: 0, left: TOTAL, t: 0, tools: Array(players).fill(0), n: { pump: 0, filter: 0, desal: 0, bottle: 0 }, up: { price: 0, pump: 0, pipe: 0, mach: 0 } };
  const f = k => UP[k].f ** s.up[k];
  const rate = () => {
    const L = s.n.pump * BUILD.pump.rate * f('pump'), m = k => s.n[k] * BUILD[k].rate * f('mach');
    const a = Math.min(L, m('filter')), b = Math.min(a, m('desal')), c = Math.min(b, m('bottle'));
    return { L, cash: (L - a + (a - b) * VALUE.filter + (b - c) * VALUE.desal + c * VALUE.desal * VALUE.bottle) * f('price') };
  };
  const total = () => rate().cash + s.tools.reduce((a, t) => a + TOOLS[t].rate, 0) * f('price') * .6;
  const buys = [], marks = []; let busy = 0, last = 0, gap = 0;
  while (s.left > 0 && s.t < 12 * 3600) {
    const r = rate(), hand = s.tools.reduce((a, t) => a + TOOLS[t].rate, 0) * (busy > s.t ? .2 : .9);
    const d = Math.min(s.left, r.L + hand); s.left -= d; const c = r.cash + hand * f('price'); s.money += c; s.earned += c; s.t++;
    for (let k = 0; k < 6; k++) if (!marks[k] && s.left <= SHELF_LEFT[k] + 1) { marks[k] = s.t; busy = Math.max(busy, s.t) + 90 / players; }
    if (busy > s.t) continue;
    const base = total(), opts = [];
    const tryIt = (name, cost, need, go, undo, sec) => { if (s.earned < need) return; go(); const g = total() - base; undo(); if (g > base * .001) opts.push({ name, cost, go, sec, score: cost / g + Math.max(0, cost - s.money) / base }); };
    s.tools.forEach((t, i) => { if (TOOLS[t + 1]) tryIt('tool', TOOLS[t + 1].cost, 0, () => s.tools[i]++, () => s.tools[i]--, 4); });
    for (const k in s.n) tryIt(k, BUILD[k].cost * BUILD[k].grow ** s.n[k] + 40, BUILD[k].need, () => s.n[k]++, () => s.n[k]--, 20);
    tryIt('pump+', BUILD.pump.cost * BUILD.pump.grow ** s.n.pump + BUILD.filter.cost * BUILD.filter.grow ** s.n.filter, BUILD.filter.need, () => { s.n.pump++; s.n.filter++; }, () => { s.n.pump--; s.n.filter--; }, 40);
    for (const k of ['price', 'pump', 'mach']) if (s.up[k] < UP[k].max) tryIt(k, UP[k].base * UP[k].grow ** s.up[k] * (k === 'pump' ? 2 : 1), UP[k].need, () => s.up[k]++, () => s.up[k]--, 4);
    tryIt('beide', UP.pump.base * UP.pump.grow ** s.up.pump * 2 + UP.mach.base * UP.mach.grow ** s.up.mach, UP.mach.need, () => { s.up.pump++; s.up.mach++; }, () => { s.up.pump--; s.up.mach--; }, 8);
    opts.sort((a, b) => a.score - b.score); const o = opts[0];
    if (o && s.money >= o.cost) { s.money -= o.cost; o.go(); busy = s.t + o.sec / players; gap = Math.max(gap, s.t - last); last = s.t; buys.push([s.t, o.name]);
      if (log) console.log((s.t / 60).toFixed(1).padStart(6), o.name.padEnd(7), 'L/s', rate().L.toFixed(0), '€/s', total().toFixed(0), 'übrig', (s.left / TOTAL * 100).toFixed(2) + '%', JSON.stringify(s.n), JSON.stringify(s.up)); }
  }
  return { min: s.t / 60, gap: gap / 60, tail: (s.t - last) / 60, n: buys.length, marks: marks.map(m => Math.round(m / 60)), s };
}
if (process.argv[1].endsWith('bot.mjs')) for (const p of [1, 2, 4]) { const r = play(p, p === 1 && process.argv[2] === 'log'); console.log(p, 'Spieler:', r.min.toFixed(0), 'min | längste Pause', r.gap.toFixed(1), '| nach letztem Kauf', r.tail.toFixed(1), '| Käufe', r.n, '| Terrassen frei nach min', r.marks.join(' '), JSON.stringify(r.s.n), JSON.stringify(r.s.up), r.s.tools.join()); }
