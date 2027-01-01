import test from 'node:test'; import assert from 'node:assert/strict';
import { World, BUILD, SKILL, MOUTHS, STRAWS, holds, total } from '../public/sim.js'; import { globe, sizeOf, DEPTH } from '../public/globe.js';
const g = globe(1), { at, NB, BACK, DIR, OFFICE, START, CELLS, H, R, M, dist } = g;
const near = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} statt ${b}`);
const pos = i => [0, 1, 2].map(k => DIR[i * 3 + k] * R), stand = (w, i, u = 0, t = -1, p = 'p') => assert.equal(w.act(p, { a: 'pos', p: pos(i), f: [0, 0, 1], u, t }, 'Ben'), '');
const rich = () => { const w = new World(); w.players.set('p', {}); w.sink(w.all * .9); w.events = []; w.money = w.earned = 1e9; w.me('p').inv = Object.fromEntries(Object.keys(BUILD).map(k => [k, 999])); w.up.hose = 300; w.up.pump = 20; return w; };
const put = (w, t, i, d = 0) => assert.equal(w.act('p', { a: 'build', t, i, d }), '', `${t} auf ${i}`);
const U = M / 2 + 6, V = M / 2 - 5, c = (u, v) => at(2, u, v), PUMP = .5 * 1.05 ** 20; // erstes Feld nördlich (-v) vom Büro; Maschinen mit Ausgang 2 (+v) zeigen zum Büro
const line = (w, kinds) => kinds.forEach((k, n) => put(w, k, c(U, V - n), 2));
let COAST = -1, INLAND = -1; { let b = 1e9; for (let i = 0; i < CELLS; i++) if (H[i] < -.1 && dist(i, OFFICE) < b) { b = dist(i, OFFICE); COAST = i; } b = 1e9; for (let i = 0; i < CELLS; i++) if (H[i] > 0 && dist(i, COAST) < b) { b = dist(i, COAST); INLAND = i; } }
test('Jedes Feld hat vier gegenseitige Nachbarn, Gelände bleibt begehbar, mehr Leute heißt größere Kugel', () => {
  for (const crew of [1, 16]) { const { NB, BACK, CELLS, H } = globe(crew); for (let i = 0; i < CELLS * 4; i++) { assert.equal(NB[NB[i] * 4 + BACK[i]], i >> 2); assert.ok(Math.abs(H[NB[i]] - H[i >> 2]) < 1.01); } assert.ok(H.every(h => h >= -DEPTH)); }
  for (let n = 2; n <= 16; n++) { assert.ok(sizeOf(n) >= sizeOf(n - 1)); assert.ok(total(n) > total(n - 1)); assert.ok(total(n) / n < total(n - 1) / (n - 1)); }
});
test('Mund wird voll, Station zahlt, Skills und größerer Mund wirken', () => {
  const w = new World(); w.players.set('p', {}); stand(w, INLAND, 1, COAST); for (let i = 0; i < 50; i++) w.tick(.1); near(w.me('p').m, 2); assert.equal(w.money, 0); near(w.all - w.left, 2);
  stand(w, OFFICE); for (let i = 0; i < 10; i++) w.tick(.1); assert.equal(w.me('p').m, 0); near(w.money, 2);
  w.money = 1000; assert.equal(w.act('p', { a: 'gear', id: 'mouth' }), ''); for (const id of ['size', 'size', 'suck']) assert.equal(w.act('p', { a: 'skill', id }), ''); near(holds(w.me('p')), MOUTHS[1].v * 1.05 ** 2); assert.equal(w.money, 1000 - 25 - SKILL.size.base - Math.round(SKILL.size.base * SKILL.size.grow) - SKILL.suck.base);
  stand(w, INLAND, 1, COAST); w.tick(1); near(w.me('p').m, STRAWS[0].v * 1.05); for (let i = 0; i < 80; i++) w.tick(.1); near(w.me('p').m, holds(w.me('p')));
  stand(w, INLAND, 2, COAST); w.tick(1); assert.equal(w.me('p').p, 0, 'ohne Eimer kein Schöpfen'); w.act('p', { a: 'gear', id: 'pail' }); for (let i = 0; i < 35; i++) w.tick(.1); near(w.me('p').p, 6);
});
test('Der Spiegel sinkt überall gleich und legt dabei immer mehr Land frei', () => {
  const w = new World(), dry = () => { let n = 0; for (let i = 0; i < CELLS; i++) { const a = w.wet(i); assert.equal(a, H[i] < w.level - .01); if (!a) n++; } return n; }; let last = dry(), names = [];
  for (let k = 1; k <= 20; k++) { w.sink((w.all - w.left) * .9 + w.all * .004); const n = dry(); assert.ok(n >= last); last = n; names.push(...w.events.splice(0).map(e => e.n)); }
  w.sink(1e12); names.push(...w.events.splice(0).map(e => e.n)); assert.equal(w.left, 0); assert.equal(dry(), CELLS); for (const b of Object.values(BUILD)) assert.equal(names.filter(n => n === b.name).length, 1, b.name);
});
test('Bauteile schalten erst mit dem Wasserstand frei', () => { const w = new World(); w.players.set('p', {}); w.money = 1e6; assert.match(w.act('p', { a: 'part', t: 'pump' }), /freigeschaltet/); assert.match(w.act('p', { a: 'up', id: 'mach' }), /freigeschaltet/); while (w.share < .021) w.sink(100); assert.equal(w.act('p', { a: 'part', t: 'pump' }), ''); assert.match(w.act('p', { a: 'part', t: 'filter' }), /freigeschaltet/); });
test('Pumpe fällt trocken, wenn der Spiegel sinkt, und läuft mit längerem Schlauch weiter', () => {
  const w = new World(); w.players.set('p', {}); w.me('p').inv = { pump: 1, station: 1 }; put(w, 'station', NB[INLAND * 4]); put(w, 'pump', INLAND); w.tick(1); assert.equal(w.b.get(INLAND).e.s, 'ok'); near(w.money, .5);
  while (w.b.get(INLAND).e.s === 'ok' && w.share < .9) { w.sink(w.all * .002); w.tick(.1); w.tick(.1); } assert.equal(w.b.get(INLAND).e.s, 'dry'); assert.ok(w.share > .01); w.up.hose = 12; w.dirty = true; w.tick(.1); assert.equal(w.b.get(INLAND).e.s, 'ok');
});
test('Jede Stufe erhöht den Wert, ausgelassene Stufen nicht', () => { const all = ['lemo', 'fizz', 'desal', 'filter']; for (const [kinds, v] of [[['filter'], 1.2], [['desal', 'filter'], 1.5], [['desal'], 1], [['fizz', 'desal', 'filter'], 1.8], [all, 2.2], [['belt', 'bottle', ...all], 3]]) { const w = rich(); line(w, [...kinds, 'pump']); w.solve(); const q = Math.min(PUMP, 1.5); near(w.flow.litres, kinds.includes('filter') ? q : Math.min(PUMP, 2.5)); near(w.flow.cash / w.flow.litres, v); } });
test('Rohrnetz begrenzt, Filter zuerst, Rest roh', () => {
  const w = rich(); w.up.pump = 40; for (let n = 0; n < 3; n++) put(w, 'pipe', c(U, V - n)); for (const [a, b] of [[U, V - 3], [U - 1, V], [U - 1, V - 1]]) put(w, 'pump', c(a, b)); w.solve(); near(w.flow.litres, 8);
  const o = rich(); put(o, 'pipe', c(U, V)); put(o, 'pipe', c(U, V - 1)); put(o, 'pipe', c(U + 1, V - 1)); put(o, 'filter', c(U + 1, V), 2); for (const [a, b] of [[U - 1, V], [U - 1, V - 1], [U, V - 2]]) put(o, 'pump', c(a, b)); o.solve(); near(o.flow.litres, PUMP * 3); near(o.flow.cash, PUMP * 3 + 1.5 * .2);
});
test('Kreise erzeugen weder Geld noch Wasser', () => { const w = rich(), a = U - 14, b = V + 4; put(w, 'pump', c(a, b)); put(w, 'pipe', c(a + 1, b)); put(w, 'filter', c(a + 2, b), 1); for (const [x, y] of [[3, 0], [3, 1], [2, 1], [1, 1]]) put(w, 'pipe', c(a + x, b + y)); w.solve(); assert.equal(w.flow.litres, 0); });
test('Geld gemeinsam, Inventar und Skills persönlich, Rückgabe zum vollen Preis', () => {
  const w = new World(); w.sink(w.all * .9); w.players.set('p', {}); w.players.set('q', {}); w.money = w.earned = 5000; assert.equal(w.act('p', { a: 'part', t: 'pipe' }), ''); assert.equal(w.me('p').inv.pipe, 10); assert.equal(w.me('q').inv.pipe, undefined);
  for (const t of ['pump', 'pump', 'pump']) w.act('p', { a: 'part', t }); w.act('p', { a: 'build', t: 'filter', i: START, d: 0 }); assert.ok(!w.b.size); for (let k = 0; k < 3; k++) w.act('p', { a: 'sell', t: 'pump' }); w.act('p', { a: 'sell', t: 'pipe' }); assert.equal(w.money, 5000); assert.match(w.act('q', { a: 'sell', t: 'pipe' }), /nichts/); w.act('p', { a: 'skill', id: 'speed' }); assert.equal(w.me('q').sk.speed, undefined);
});
test('Unsinnige Eingaben ändern nichts', () => { const w = rich(), a = JSON.stringify(w.save(0)); for (const m of [null, 5, {}, { a: 'build', t: '__proto__', i: 1, d: 0 }, { a: 'build', t: 'pump', i: 1.5, d: 0 }, { a: 'build', t: 'pipe', i: 1e9, d: 0 }, { a: 'up', id: 'constructor' }, { a: 'skill', id: 'toString' }, { a: 'gear', id: 'toString' }, { a: 'part', t: 'valueOf' }, { a: 'sell', t: 'x' }, { a: 'pos', p: [NaN, 0, 0], f: [0, 0, 1], u: 1, t: 2 }, { a: 'pos', p: [0, 0, 0], f: [0, 0, 1], u: 1, t: 2 }, { a: 'remove', i: -1 }]) w.act('p', m); assert.equal(JSON.stringify(w.save(0)), a); });
test('Speichern, Laden, Weiterlaufen ohne Spieler', () => {
  const w = rich(); line(w, ['pump']); w.me('p').sk.size = 4; w.tick(1); const s = JSON.parse(JSON.stringify(w.save(1000))), v = new World(s, 1000 + 3600e3); near(v.away.litres, PUMP * 3600); near(v.money - w.money, PUMP * 3600); assert.equal(v.me('p').sk.size, 4); assert.equal(v.me('p').inv.pipe, 999); near(v.share, w.share); assert.equal(new World(new World(null, 0, 5).save(0), 0, 1).crew, 5);
});
test('Starke Pumpen mit langen Schläuchen leeren den Rest, dann ist Schluss', () => { const w = rich(); w.up.hose = 300; w.up.pump = 120; w.up.pipe = 60; line(w, ['pump']); let n = 0; while (!w.done && n++ < 20000) w.tick(20); assert.ok(w.done); assert.equal(w.left, 0); assert.equal(w.level, -DEPTH); });
