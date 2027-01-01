// Testspieler fürs Tempo: rechnet mit den echten Zahlen aus sim.js, Laufen und Bauen nur als Zeitaufwand. Kauft, was sich am schnellsten lohnt.
// Aufruf: node test/bot.mjs            alle Gruppengrößen
//         node test/bot.mjs 4 log      eine Gruppe mit Verlauf
import { BUILD, UP, GEAR, SKILL, STRAWS, PAILS, SCOOP, DUMP, HOSE, holds, skill, total, drainedShare } from '../public/sim.js'; import { sizeOf } from '../public/globe.js';
const CHAIN = ['filter', 'desal', 'fizz', 'lemo', 'bottle'], BUSY = 1.6; // BUSY: Menschen sind langsamer als der Plan
export function play(crew, log, all = total(crew)) {
  const g = Array.from({ length: crew }, () => ({ straw: 0, mouth: 0, pail: 0, sk: {} })), n = { pump: 0 }, up = {}; for (const k of CHAIN) n[k] = 0; for (const k in UP) up[k] = 0;
  const coast = sizeOf(crew) * 76 / 60 * Math.PI - 60, mult = k => k === 'price' ? 1 + .05 * up.price : UP[k].f ** up[k];
  const hand = x => { const m = holds(x), p = PAILS[x.pail].v; return (m + p) / (m / (STRAWS[x.straw].v * skill(x, 'suck')) + (p ? SCOOP : 0) + 20 / (7.5 * skill(x, 'speed')) * (p ? 1 + .25 * skill(x, 'carry') : 1) + DUMP + 2); };
  const plant = () => { const L = n.pump * BUILD.pump.rate * mult('pump'); let q = L, v = 1, cash = 0; for (const k of CHAIN) { const o = Math.min(q, n[k] * BUILD[k].rate * mult('mach')); cash += (q - o) * v; q = o; v = k === 'bottle' ? 3 : BUILD[k].value; } return { L, cash: cash + q * v }; };
  let t = 0, busy = 0, drained = 0, money = 0, last = 0, gap = 0, buys = 0, at = 0, next = 0, share = 0; const marks = [], marked = [5, 10, 25, 50, 75, 90], when = {}, dt = 2;
  while (drained < all && t < 40 * 3600) {
    const work = busy > t ? 1 - .7 / crew : 1, h = g.reduce((a, x) => a + hand(x), 0) * work, p = plant(), L = h + p.L, cash = (h + p.cash) * mult('price');
    drained += L * dt; money += cash * dt; t += dt; share = Math.min(1, drainedShare(drained, all)) * 100; while (marked.length && share >= marked[0]) marks.push(`${marked.shift()}%:${(t / 3600).toFixed(1)}h`);
    if (log && t >= next) { next += 1800; console.log((t / 3600).toFixed(1).padStart(5), 'h', share.toFixed(1) + '%', 'Hand', h.toFixed(1), 'Pumpen', p.L.toFixed(1), 'L/s', cash.toFixed(1), '€/s Käufe', buys, JSON.stringify(n), JSON.stringify(up), JSON.stringify(g[0])); }
    if (busy > t) continue;
    if (n.pump && share / 100 * coast - at > HOSE + 2 * up.hose - 4) { at = share / 100 * coast; busy = t + (20 + 5 * n.pump) * BUSY / crew; continue; } // Küste ist weg, Pumpen umsetzen
    const base = (g.reduce((a, x) => a + hand(x), 0) + p.cash) * mult('price'), o = [], opt = (cost, need, go, undo, sec) => { if (share < need) return; go(); const d = (g.reduce((a, x) => a + hand(x), 0) + plant().cash) * mult('price') - base; undo(); if (d > 1e-6) o.push({ cost, go, sec, s: cost / d + Math.max(0, cost - money) / base }); };
    for (const x of g) { for (const k in GEAR) { const q = GEAR[k][x[k] + 1]; if (q) opt(q.cost, 0, () => x[k]++, () => x[k]--, 4); } for (const k of ['size', 'suck', 'speed', 'carry']) { const c = x.sk[k] | 0; if (c < SKILL[k].max) opt(SKILL[k].base * SKILL[k].grow ** c, 0, () => { x.sk[k] = c + 1; }, () => { x.sk[k] = c; }, 3); } }
    const c = k => BUILD[k].cost * BUILD[k].grow ** n[k]; opt(c('pump') + 40, BUILD.pump.at, () => n.pump++, () => n.pump--, 20); for (const k of CHAIN) opt(c(k) + 40, BUILD[k].at, () => n[k]++, () => n[k]--, 25);
    for (const k of ['price', 'pump', 'mach']) if (up[k] < UP[k].max) opt(UP[k].base * UP[k].grow ** up[k], UP[k].at, () => up[k]++, () => up[k]--, 3);
    if (n.pump > 3 && share > UP.hose.at && up.hose < UP.hose.max && money > UP.hose.base * UP.hose.grow ** up.hose * 2) { money -= UP.hose.base * UP.hose.grow ** up.hose; up.hose++; buys++; busy = t + 3; continue; }
    o.sort((a, b) => a.s - b.s); const q = o[0]; if (q && money >= q.cost) { money -= q.cost; q.go(); buys++; busy = t + q.sec * BUSY / crew; gap = Math.max(gap, t - last); last = t; }
  }
  return { h: t / 3600, text: `${crew} Spieler: ${(t / 3600).toFixed(1)} h | ${(all / 1e6).toFixed(2)} Mio. L | längste Pause ${(gap / 60).toFixed(0)} min | ${buys} Käufe | ${marks.join(' ')}` };
}
if (process.argv[1]?.endsWith('bot.mjs')) for (const c of process.argv[2] ? [+process.argv[2]] : [1, 2, 4, 8, 16]) console.log(play(c, process.argv[3] === 'log').text);
