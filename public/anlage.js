// Strom und Kamele: hängt Kabel zwischen die Masten und lässt die Kamele laufen. Gerechnet wird in sim.js, hier wird nur gezeigt
import * as T from 'three';
import { wiring, CAMEL, UP, SOURCE } from './sim.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), TOP = { pole: 3.28, wind: 1, storm: 1.6, solar: .75, battery: 1.15, electro: 1.05, geo: 1.4 };
// Nur die nötigen Kabel: Masten untereinander ohne Umwege, alles andere zum nächsten Masten oder zur nächsten Quelle
function tidy(g, map) {
  const all = wiring(g, map), pole = i => map.get(i).t === 'pole', out = [], best = new Map(), near = new Map(), poles = all.filter(([a, b]) => pole(a) && pole(b));
  for (const [a, b] of poles) for (const [x, y] of [[a, b], [b, a]]) { if (!near.has(x)) near.set(x, new Set()); near.get(x).add(y); }
  for (const [a, b] of poles) { const d = g.dist(a, b); if (![...near.get(a)].some(c => near.get(b).has(c) && g.dist(a, c) < d && g.dist(b, c) < d)) out.push([a, b]); }
  for (const [a, b] of all) if (!(pole(a) && pole(b))) { const d = g.dist(a, b) - (pole(a) ? 4 : 0), o = best.get(b); if (!o || d < o[1]) best.set(b, [a, d]); }
  for (const [b, [a]] of best) out.push([a, b]); return out;
}
export function makeWires(inst, tube) {
  const mesh = inst(new T.CylinderGeometry(.022, .022, 1, 4), new T.MeshLambertMaterial({ color: '#2b2f33' }), 4000); mesh.castShadow = mesh.receiveShadow = false; let key = '';
  return (g, layout, spot, ground, size) => {
    const l = [...layout.values()].filter(b => b.t === 'pole' || b.cap && b.pow), k = size + l.map(b => b.t + b.i).join(); if (k === key) return; key = k; mesh.count = 0;
    for (const [a, b] of tidy(g, layout)) { const A = spot(a, TOP[layout.get(a).t] ?? 1.3), B = spot(b, TOP[layout.get(b).t] ?? 1.3), d = A.distanceTo(B), n = d > 8 ? 9 : 5; let p = A; for (let i = 1; i <= n; i++) { const t = i / n, q = A.clone().lerp(B, t), r = q.length(); q.multiplyScalar((r - Math.sin(t * Math.PI) * Math.min(.9, d * .07) + d * d / 8 / r * 4 * t * (1 - t)) / r); tube(mesh, p, q, '#ffffff'); p = q; } }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}
// Wo ist ein Kamel gerade: hin, trinken, zurück, ausleeren. Aus der Spielzeit gerechnet, darum sehen es alle gleich
const A = V(), B = V(), N = V(), F = V(), X = V();
export function walkCamel(m, time, up, dist, ground, rad, level, ups) {
  const b = m.b; if (b.to < 0) return 0; const d = dist(b.i, b.to), v = CAMEL.speed * UP.camel.f ** ups.camel, leg = d / v, half = CAMEL.stop / 2, all = 2 * (leg + half), t = (time + b.i * 7.3) % all;
  let k, back = false, go = true; if (t < leg) k = t / leg; else if (t < leg + half) { k = 1; go = false; } else if (t < 2 * leg + half) { k = 1 - (t - leg - half) / leg; back = true; } else { k = 0; go = false; back = true; }
  up(b.i, A); up(b.to, B); const w = Math.acos(Math.min(1, A.dot(B))) || 1e-6, s = Math.sin(w); k = Math.max(0, k * (1 - Math.min(.9, 1.6 / d))); // bleibt kurz vor dem Wasser stehen
  N.copy(A).multiplyScalar(Math.sin((1 - k) * w) / s).addScaledVector(B, Math.sin(k * w) / s).normalize(); F.copy(back ? A : B).addScaledVector(N, -N.dot(back ? A : B)); if (F.lengthSq() < 1e-9) F.copy(B).addScaledVector(N, -N.dot(B)); F.normalize();
  X.crossVectors(N, F); m.m.makeBasis(X, N, F).setPosition(N.x * (rad + Math.max(ground(N.x, N.y, N.z), level - .5)), N.y * (rad + Math.max(ground(N.x, N.y, N.z), level - .5)), N.z * (rad + Math.max(ground(N.x, N.y, N.z), level - .5))); m.up.copy(N);
  b.gait = go ? t * v * 1.9 : 0; b.drink = !go && !back; return 1;
}
export const powered = (b, B) => !!(B.kw || SOURCE(b.t));
