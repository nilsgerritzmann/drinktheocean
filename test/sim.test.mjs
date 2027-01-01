import test from 'node:test'; import assert from 'node:assert/strict';
import { World, TOTAL, H, N, idx, OFFICE, SHELF, levelFor, volumeAt, UP } from '../public/sim.js';
const near = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} statt ${b}`);
const rich = () => { const w = new World(); w.money = 1e9; w.earned = 1e9; w.players.set('p', { x: 80, z: 130, drink: false }); return w; };
const put = (w, t, x, z, d = 0) => assert.equal(w.act('p', { a: 'build', t, x, z, d }), '', `${t} ${x},${z}`);
// Küstenfeld suchen: trocken, Wasser in Reichweite, westlich vom Büro auf Höhe des Büros
const Z = OFFICE.z;
test('Pegel und Menge passen zusammen', () => { near(levelFor(TOTAL), 0); near(volumeAt(levelFor(TOTAL / 2)), TOTAL / 2); assert.equal(levelFor(0), SHELF[5]); });
test('Pumpe ohne Abfluss verdient nichts, mit Rohr schon', () => {
  const w = rich(), px = 45; let pz = Z - 1; while (!w.waterNear(px, pz, 3)) pz--;
  put(w, 'pump', px, pz); w.tick(1); assert.equal(w.flow.cash, 0);
  for (let z = pz + 1; z < Z; z++) put(w, 'pipe', px, z);
  w.tick(1); near(w.flow.litres, 3); near(w.flow.cash, 3); near(TOTAL - w.left, 3);
});
function line(w, kinds) { w.wet = () => false; // trockener Teststrand, Gebäude in einer Reihe ab Büro
  const x = OFFICE.x; let z = Z - 1; const at = [];
  for (const k of kinds) { put(w, k, x, z, 2); at.push(idx(x, z)); z--; } return at;
}
test('Filter, Entsalzer, Abfüller erhöhen den Wert', () => {
  for (const [kinds, v] of [[['filter'], 3], [['desal', 'filter'], 8], [['desal'], 1], [['belt', 'bottle', 'desal', 'filter'], 24]]) {
    const w = rich(); w.waterNear = () => true;
    line(w, [...kinds, 'pump']); w.solve(); near(w.flow.litres, 3); near(w.flow.cash, 3 * v);
  }
});
test('Rohrnetz und Maschinen begrenzen den Durchfluss', () => {
  const w = rich(); w.waterNear = () => true; const x = OFFICE.x;
  for (let z = Z - 1; z > Z - 4; z--) put(w, 'pipe', x, z);
  put(w, 'pump', x, Z - 4);
  for (const [a, b] of [[x - 1, Z - 1], [x - 1, Z - 2], [x + 1, Z - 2], [x - 1, Z - 3], [x + 1, Z - 3]]) put(w, 'pump', a, b);
  w.solve(); near(w.flow.litres, 12);
  const f = rich(); f.waterNear = () => true; put(f, 'filter', x, Z - 1, 2); put(f, 'pipe', x, Z - 2);
  for (const d of [[x - 1, Z - 2], [x + 1, Z - 2], [x, Z - 3]]) put(f, 'pump', ...d);
  f.solve(); near(f.flow.litres, 6); near(f.flow.cash, 18);
});
test('Überlauf: Filter zuerst, Rest roh ins Büro', () => {
  const w = rich(); w.waterNear = () => true; const x = OFFICE.x;
  put(w, 'pipe', x, Z - 1); put(w, 'pipe', x + 1, Z - 2); put(w, 'pipe', x, Z - 2); put(w, 'filter', x + 1, Z - 1, 2);
  for (const d of [[x - 1, Z - 1], [x - 1, Z - 2], [x, Z - 3]]) put(w, 'pump', ...d);
  w.solve(); near(w.flow.litres, 9); near(w.flow.cash, 6 * 3 + 3);
});
test('Pumpen nur am Wasser; auf tieferer Terrasse mit Rohr bis nach oben', () => {
  const w = rich(); assert.equal(w.act('p', { a: 'build', t: 'pump', x: 50, z: 72, d: 0 }), 'Zu weit weg vom Wasser');
  w.left = TOTAL * .36; w.tick(1); let q = 66; while (!w.waterNear(46, q, 3)) q--; put(w, 'pump', 46, q); for (let k = q + 1; k < Z; k++) put(w, 'pipe', 46, k); w.tick(1); near(w.flow.cash, 3);
});
test('Kreise erzeugen weder Geld noch Wasser', () => {
  const w = rich(); w.waterNear = () => true;
  put(w, 'pump', 50, 67); put(w, 'pipe', 51, 67); put(w, 'filter', 52, 67, 1); put(w, 'pipe', 53, 67); put(w, 'pipe', 53, 68); put(w, 'pipe', 52, 68); put(w, 'pipe', 51, 68);
  w.solve(); assert.equal(w.flow.cash, 0); assert.equal(w.flow.litres, 0);
  for (const [x, z, d] of [[55, 67, 1], [56, 67, 2], [56, 68, 3], [55, 68, 0]]) put(w, 'belt', x, z, d);
  put(w, 'bottle', 54, 67, 1); w.solve(); assert.equal(w.flow.cash, 0);
});
test('Konto gemeinsam, Strohhalm persönlich; Abriss erstattet voll', () => {
  const w = rich(); w.players.set('q', { x: 1, z: 1 }); const m = w.money;
  assert.equal(w.act('p', { a: 'tool' }), ''); assert.equal(w.tool('p'), 1); assert.equal(w.tool('q'), 0); assert.ok(w.money < m);
  const k = w.money; put(w, 'filter', 50, 70); put(w, 'filter', 51, 70); w.act('p', { a: 'remove', x: 50, z: 70 }); w.act('p', { a: 'remove', x: 51, z: 70 }); assert.equal(w.money, k);
});
test('Unsinnige Eingaben ändern nichts', () => {
  const w = rich(), before = JSON.stringify(w.save(0));
  for (const m of [null, 5, {}, { a: 'build', t: '__proto__', x: 1, z: 1, d: 0 }, { a: 'build', t: 'pump', x: 1.5, z: 1, d: 0 }, { a: 'build', t: 'pump', x: 40, z: 36, d: 0 }, { a: 'up', id: 'constructor' }, { a: 'pos', x: NaN, z: 1 }, { a: 'remove', x: -1, z: 0 }, { a: 'turn', x: 1e9, z: 0 }]) w.act('p', m);
  assert.equal(JSON.stringify(w.save(0)), before);
});
test('Speichern, Laden und Weiterlaufen ohne Spieler', () => {
  const w = rich(), px = 45; let pz = Z - 1; while (!w.waterNear(px, pz, 3)) pz--;
  put(w, 'pump', px, pz); for (let z = pz + 1; z < Z; z++) put(w, 'pipe', px, z);
  const s = JSON.parse(JSON.stringify(w.save(1000))), v = new World(s, 1000 + 3600e3);
  near(v.away.litres, 3 * 3600); near(v.money - w.money, 3 * 3600);
  s.up.pump = 12; const u = new World(s, 1000 + 1e9); assert.ok(!u.done && u.left > 0, 'Pumpe am Strand darf nicht den ganzen Ozean leeren');
});
