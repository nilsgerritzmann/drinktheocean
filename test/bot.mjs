// Testspieler fürs Tempo: rechnet mit den echten Zahlen aus sim.js, Laufen und Bauen nur als Zeitaufwand. Kauft, was sich am schnellsten lohnt,
// und zu jeder Maschine gleich den Strom dazu. Aufruf: node test/bot.mjs            alle Gruppengrößen
//                                                      node test/bot.mjs 4 log      eine Gruppe mit Verlauf
import { BUILD, UP, GEAR, SKILL, STRAWS, PAILS, CAMEL, HOSE_UP, mulOf, SCOOP, DUMP, HOSE, holds, skill, total, drainedShare } from '../public/sim.js'; import { sizeOf } from '../public/globe.js';
const TWIN = { filter: 'fine', desal: 'salin', fizz: 'gush', lemo: 'brew' }, CHAIN = ['filter', 'desal', 'fizz', 'lemo', 'bottle'], BUSY = 1.6, WAY = 22; // BUSY: Menschen sind langsamer als der Plan. WAY: Meter von der Station zum Wasser
const AVG = { wind: .75, solar: .38 }; // so viel vom besten Wetter kommt im Schnitt an
export function play(crew, log, all = total(crew)) {
  const g = Array(crew).fill({ straw: 0, mouth: 0, pail: 0, sk: {} }), n = { camel: 0, pump: 0, dive: 0, big: 0, wind: 0, solar: 0 }, up = {}; for (const k of CHAIN) { n[k] = 0; if (TWIN[k]) n[TWIN[k]] = 0; } for (const k in UP) up[k] = 0;
  const coast = sizeOf(crew) * 76 / 60 * Math.PI - 60, mult = k => mulOf(k, up[k]), price = (b, c) => b.cost * b.grow ** c, upCost = k => up[k] < UP[k].max ? UP[k].base * UP[k].grow ** up[k] : Infinity;
  const hand = x => { const m = holds(x), p = PAILS[x.pail].v; return (m + p) / (m / (STRAWS[x.straw].v * skill(x, 'suck')) + (p ? SCOOP : 0) + 20 / (7.5 * skill(x, 'speed')) * (p ? 1 + .25 * skill(x, 'carry') : 1) + DUMP + 2); };
  const plant = () => {
    const camels = n.camel * CAMEL.load * mult('hump') / (2 * WAY / (CAMEL.speed * mult('camel')) + CAMEL.stop), L = (n.pump * BUILD.pump.rate + n.dive * BUILD.dive.rate + n.big * BUILD.big.rate) * mult('pump'); let q = L, v = 1, cash = camels, kw = n.pump * BUILD.pump.kw + n.dive * BUILD.dive.kw + n.big * BUILD.big.kw;
    for (const k of CHAIN) { const T = TWIN[k], big = T ? n[T] : 0, cap = (n[k] * BUILD[k].rate + (big ? big * BUILD[T].rate : 0)) * mult('mach'), o = Math.min(q, cap); cash += (q - o) * v + o * (BUILD[k].salt || 0); kw += cap ? (n[k] * BUILD[k].kw + (big ? big * BUILD[T].kw : 0)) * o / cap : 0; q = o; v = k === 'bottle' ? v * BUILD.bottle.times : BUILD[k].value; } return { L: L + camels, cash: cash + q * v, kw };
  };
  const have = () => (n.wind * BUILD.wind.gen * AVG.wind + n.solar * BUILD.solar.gen * AVG.solar) * mult('power');
  let t = 0, busy = 0, drained = 0, money = 0, last = 0, gap = 0, buys = 0, at = 0, next = 0, share = 0; const news = [...Object.values(BUILD), ...Object.values(UP)].filter(b => b.at > 0).sort((a, b) => a.at - b.at), when = [], first = {}; const marks = [], marked = [5, 10, 25, 50, 75, 90], dt = 2;
  // billigster Weg, kw mehr Strom zu bekommen: Windrad, Solarpanel mit Batterie, bessere Quellen. cap: mehr als das lohnt nicht
  const juice = () => { let c = 0, k = 0; const steps = [], undo = []; while (plant().kw > have() + 1e-9 && k++ < 60) { const o = [['wind', price(BUILD.wind, n.wind) + 25, BUILD.wind.gen * AVG.wind * mult('power')]]; if (share >= BUILD.solar.at) o.push(['solar', price(BUILD.solar, n.solar) + price(BUILD.battery, n.solar * .4) * .4 + 25, BUILD.solar.gen * AVG.solar * mult('power')]); if (share >= UP.power.at) o.push(['power', upCost('power'), have() * .2]); o.sort((a, b) => a[1] / a[2] - b[1] / b[2]); const q = o[0]; c += q[1]; steps.push(q[0]); if (q[0] === 'power') up.power++; else n[q[0]]++; undo.push(q[0]); } for (const q of undo) if (q === 'power') up.power--; else n[q]--; return { c, steps }; };
  while (drained < all && t < 40 * 3600) {
    const work = busy > t ? 1 - .7 / crew : 1, h = g.reduce((a, x) => a + hand(x), 0) * work, p = plant(), L = h + p.L, cash = (h + p.cash) * mult('price');
    drained += L * dt; money += cash * dt; t += dt; share = Math.min(1, drainedShare(drained, all)) * 100; while (marked.length && share >= marked[0]) marks.push(`${marked.shift()}%:${(t / 3600).toFixed(1)}h`);
    while (news.length && share >= news[0].at) when.push(`${(t / 60).toFixed(0)} ${news.shift().name}`); for (const k in n) if (n[k] && !first[k]) first[k] = (t / 60).toFixed(0);
    if (log && t >= next) { next += 1800; console.log((t / 3600).toFixed(1).padStart(5), 'h', share.toFixed(1) + '%', 'Hand', h.toFixed(1), 'Anlage', p.L.toFixed(1), 'L/s', p.kw.toFixed(0), 'kW', cash.toFixed(1), '€/s Käufe', buys, JSON.stringify(n).replace(/"/g, ''), JSON.stringify(up).replace(/"/g, ''), JSON.stringify(g[0]).replace(/"/g, '')); }
    if (busy > t) continue;
    if (n.pump && share / 100 * coast - at > HOSE + HOSE_UP * up.hose - 4) { at = share / 100 * coast; busy = t + (20 + 5 * (n.pump + n.dive + n.big)) * BUSY / crew; continue; } // Küste ist weg, Pumpen umsetzen
    const now = () => (g.reduce((a, x) => a + hand(x), 0) + plant().cash) * mult('price'), base = now(), o = [], opt = (cost, need, go, undo, sec) => { if (share < need) return; go(); const d = now() - base, j = juice(); undo(); cost += j.c; if (d > 1e-6) o.push({ cost, go: () => { go(); for (const q of j.steps) { if (q === 'power') up.power++; else n[q]++; buys++; } }, sec: sec + j.steps.length * 6, s: cost / d + Math.max(0, cost - money) / base }); };
    for (const x of g.slice(0, 1)) { for (const k in GEAR) { const q = GEAR[k][x[k] + 1]; if (q) opt(q.cost * crew, 0, () => x[k]++, () => x[k]--, 4); } for (const k of ['size', 'suck', 'speed', 'carry']) { const c = x.sk[k] | 0; if (c < SKILL[k].max) opt(SKILL[k].base * SKILL[k].grow ** c * crew, 0, () => { x.sk[k] = c + 1; }, () => { x.sk[k] = c; }, 3); } }
    for (const [k, extra] of [['camel', 0], ['pump', 40], ['dive', 40], ['big', 40], ...[...CHAIN, ...Object.values(TWIN)].map(k => [k, 40])]) opt(price(BUILD[k], n[k]) + extra, BUILD[k].at, () => n[k]++, () => n[k]--, 22);
    for (const k of ['price', 'pump', 'mach', 'camel', 'hump']) if (up[k] < UP[k].max) opt(upCost(k), UP[k].at, () => up[k]++, () => up[k]--, 3);
    if (n.pump > 3 && share > UP.hose.at && up.hose < UP.hose.max && money > upCost('hose') * 2) { money -= upCost('hose'); up.hose++; buys++; busy = t + 3; continue; }
    o.sort((a, b) => a.s - b.s); const q = o[0]; if (q && money >= q.cost) { money -= q.cost; q.go(); buys++; busy = t + q.sec * BUSY / crew; gap = Math.max(gap, t - last); last = t; }
  }
  if (log) console.log('Neu (Minute):', when.join(', '), '\nZuerst gekauft:', JSON.stringify(first));
  return { h: t / 3600, text: `${crew} Spieler: ${(t / 3600).toFixed(1)} h | ${(all / 1e6).toFixed(2)} Mio. L | längste Pause ${(gap / 60).toFixed(0)} min | ${buys} Käufe | ${marks.join(' ')}` };
}
if (process.argv[1]?.endsWith('bot.mjs')) for (const c of process.argv[2] ? [+process.argv[2]] : [1, 2, 4, 8, 16]) console.log(play(c, process.argv[3] === 'log').text);
