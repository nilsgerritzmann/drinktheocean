import test from 'node:test'; import assert from 'node:assert/strict';
import { World, TOTAL, UP, BUILD, MOUTHS } from '../public/sim.js'; import { at, NB, BACK, DIR, OFFICE, START, CELLS, CAP, R, isOffice, dist } from '../public/globe.js';
const near = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} statt ${b}`);
const pos = i => [0, 1, 2].map(k => DIR[i * 3 + k] * R), stand = (w, i, u = 0, t = -1, p = 'p') => assert.equal(w.act(p, { a: 'pos', p: pos(i), f: [0, 0, 1], u, t }, 'Nils'), '');
const rich = () => { const w = new World(); w.money = w.earned = 1e9; w.players.set('p', {}); w.finds = []; w.me('p').inv = Object.fromEntries(Object.keys(BUILD).map(k => [k, 999])); return w; };
const put = (w, t, i, d = 0) => assert.equal(w.act('p', { a: 'build', t, i, d }), '', `${t} auf ${i}`);
const U = 34, V = 25, c = (u, v) => at(2, u, v); // erstes Feld nördlich (-v) vom Büro; Maschinen mit Ausgang 2 (+v) zeigen zum Büro
const wide = () => { const w = rich(); w.up.hose = 4; return w; };
const line = (w, kinds) => kinds.forEach((k, n) => put(w, k, c(U, V - n), 2));
test('Jedes Feld hat vier gegenseitige Nachbarn', () => { for (let i = 0; i < CELLS * 4; i++) assert.equal(NB[NB[i] * 4 + BACK[i]], i >> 2); });
test('Mund wird voll, Station zahlt, größerer Mund fasst mehr', () => {
  const w = new World(); w.finds = []; w.players.set('p', {}); let t = START; while (CAP[t] <= 0) t = NB[t * 4 + 2]; let s = t; for (let k = 0; k < 2; k++) s = NB[s * 4 + BACK[NB[s * 4] * 4 + 2] * 0];
  stand(w, s, 1, t); for (let i = 0; i < 50; i++) w.tick(.1); near(w.me('p').m, 2); assert.equal(w.money, 0); near(TOTAL - w.left, 2);
  stand(w, OFFICE); for (let i = 0; i < 10; i++) w.tick(.1); assert.equal(w.me('p').m, 0); near(w.money, 2);
  w.money = 100; assert.equal(w.act('p', { a: 'gear', id: 'mouth' }), ''); stand(w, s, 1, t); for (let i = 0; i < 60; i++) w.tick(.1); near(w.me('p').m, MOUTHS[1].v);
  stand(w, s, 2, t); w.tick(1); assert.equal(w.me('p').p, 0, 'ohne Eimer kein Schöpfen'); w.act('p', { a: 'gear', id: 'pail' }); for (let i = 0; i < 30; i++) w.tick(.1); near(w.me('p').p, 15);
  stand(w, OFFICE, 1, t); const l = w.left; w.me('p').m = w.me('p').p = 0; w.tick(1); assert.equal(w.left, l, 'nicht quer über die Insel trinken');
});
test('Pumpe legt ringsum Meeresboden frei und fällt dann trocken', () => {
  const w = rich(); let i = START; while (w.nextWet(i, {}) < 0) i = NB[i * 4 + 2]; put(w, 'station', NB[i * 4]); put(w, 'pump', i); w.up.pump = 12; const a = w.left; for (let k = 0; k < 400; k++) w.tick(.5);
  assert.ok(a - w.left > 4); assert.equal(w.b.get(i).e.s, 'dry'); near(w.earned - 1e9, a - w.left, .05); w.up.hose = 1; w.dirty = true; w.tick(.1); assert.equal(w.b.get(i).e.s, 'ok');
});
test('Filter, Entsalzer, Abfüller erhöhen den Wert', () => { for (const [kinds, v] of [[['filter'], 3], [['desal', 'filter'], 8], [['desal'], 1], [['belt', 'bottle', 'desal', 'filter'], 24]]) { const w = wide(); line(w, [...kinds, 'pump']); w.solve(); near(w.flow.litres, 3); near(w.flow.cash, 3 * v); } });
test('Rohrnetz begrenzt, Filter zuerst, Rest roh', () => {
  const w = wide(); for (let n = 0; n < 3; n++) put(w, 'pipe', c(U, V - n)); for (const [a, b] of [[U, V - 3], [U - 1, V], [U - 1, V - 1], [U - 1, V - 2], [U + 1, V - 2]]) put(w, 'pump', c(a, b)); w.solve(); near(w.flow.litres, 12);
  const o = wide(); put(o, 'pipe', c(U, V)); put(o, 'pipe', c(U, V - 1)); put(o, 'pipe', c(U + 1, V - 1)); put(o, 'filter', c(U + 1, V), 2); for (const [a, b] of [[U - 1, V], [U - 1, V - 1], [U, V - 2]]) put(o, 'pump', c(a, b)); o.solve(); near(o.flow.litres, 9); near(o.flow.cash, 21);
});
test('Kreise erzeugen weder Geld noch Wasser', () => { const w = wide(); put(w, 'pump', c(26, 27)); put(w, 'pipe', c(27, 27)); put(w, 'filter', c(28, 27), 1); for (const [a, b] of [[29, 27], [29, 28], [28, 28], [27, 28]]) put(w, 'pipe', c(a, b)); w.solve(); assert.equal(w.flow.litres, 0); });
test('Geld gemeinsam, Inventar persönlich, Rückgabe zum vollen Preis', () => {
  const w = new World(); w.players.set('p', {}); w.players.set('q', {}); w.money = w.earned = 5000; assert.equal(w.act('p', { a: 'part', t: 'pipe' }), ''); assert.equal(w.me('p').inv.pipe, 10); assert.equal(w.me('q').inv.pipe, undefined);
  for (const t of ['pump', 'pump', 'pump']) w.act('p', { a: 'part', t }); w.act('p', { a: 'build', t: 'filter', i: START, d: 0 }); assert.ok(!w.b.size); for (let k = 0; k < 3; k++) w.act('p', { a: 'sell', t: 'pump' }); w.act('p', { a: 'sell', t: 'pipe' }); assert.equal(w.money, 5000); assert.match(w.act('q', { a: 'sell', t: 'pipe' }), /nichts/);
});
test('Fundstück erst nach dem Trockenlegen', () => { const w = new World(); w.players.set('p', {}); const i = w.finds[0][0]; stand(w, i); w.tick(.1); assert.equal(w.money, 0); w.take(i, 1e9); w.tick(.1); assert.equal(w.money, 20); w.tick(.1); assert.equal(w.money, 20); });
test('Unsinnige Eingaben ändern nichts', () => { const w = rich(), a = JSON.stringify(w.save(0)); for (const m of [null, 5, {}, { a: 'build', t: '__proto__', i: 1, d: 0 }, { a: 'build', t: 'pump', i: 1.5, d: 0 }, { a: 'build', t: 'pipe', i: 1e9, d: 0 }, { a: 'up', id: 'constructor' }, { a: 'gear', id: 'toString' }, { a: 'part', t: 'valueOf' }, { a: 'sell', t: 'x' }, { a: 'pos', p: [NaN, 0, 0], f: [0, 0, 1], u: 1, t: 2 }, { a: 'pos', p: [0, 0, 0], f: [0, 0, 1], u: 1, t: 2 }, { a: 'remove', i: -1 }]) w.act('p', m); assert.equal(JSON.stringify(w.save(0)), a); });
test('Speichern, Laden, Weiterlaufen ohne Spieler', () => {
  const w = wide(); line(w, ['pump']); w.tick(1); const s = JSON.parse(JSON.stringify(w.save(1000))), v = new World(s, 1000 + 3600e3); near(v.away.litres, 10800); near(v.money - w.money, 10800); assert.equal(v.me('p').inv.pipe, 999); assert.equal(v.water().length, CELLS);
});
test('Starke Pumpen leeren mit langen Schläuchen den ganzen Ozean', () => { const w = rich(); w.up.hose = 8; w.up.pump = 12; line(w, ['pump']); let n = 0; while (!w.done && n++ < 5000) w.tick(2); assert.ok(w.done); assert.equal(w.left, 0); });
