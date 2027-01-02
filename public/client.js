import * as T from 'three';
import { globe as makeGlobe, sizeOf, dirAt, LAND, DEPTH, MAX_CREW } from './globe.js';
import { makeWires, walkCamel, powered } from './anlage.js';
import { priceOf, GOALS, mulOf, PUMPS, HOSE, HOSE_UP, breath, port, SPLITS, GRID_R, CAMEL, SOURCE, STRAWS, MOUTHS, PAILS, GEAR, SKILL, BUILD, UP, ZONES, World, skill, holds, stepCost, total } from './sim.js';
import { startSound, setMute, play, loop, soundState } from './sound.js';
const $ = id => document.getElementById(id), ONLINE = !!window.ONLINE;
const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const once = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch {} } };
const fmt = (v, d = 0) => {
  if (v < 1000) return v.toLocaleString('de-DE', { maximumFractionDigits: v < 100 ? Math.max(d, v % 1 ? 1 : 0) : 0 });
  const u = ['', ' Tsd.', ' Mio.', ' Mrd.', ' Bio.', ' Brd.', ' Trio.']; let k = 0; while (v >= 999.5 && k < 6) { v /= 1000; k++; }
  return v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 }) + u[k];
};
const euro = v => fmt(v, v < 10 ? 2 : 0) + ' €';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };


// ---------- Zustand vom Spiel (Server oder lokal)
let S = null, me = 0, G = { straw: 0, mouth: 0, pail: 0, m: 0, p: 0, sk: {}, inv: {} }, layout = new Map(), peers = [], playing = false;
// Die Kugel: Felder aus globe.js, dazu glatte Höhen für Boden und Füße (CH = Ecken, HG = Feldmitte)
let RAD, GRID, CELLS, DIR, NB, BACK, H, START, OFFICE, cellAt, locate, dist, isOffice, at, CH, HG, SIZE, LEVEL = 0;
function loadGrid(crew, size) {
  const g = makeGlobe(crew, size); ({ R: RAD, M: GRID, CELLS, DIR, NB, BACK, H, START, OFFICE, cellAt, locate, dist, isOffice, at } = g);
  const N = GRID + 1, n = new Uint8Array(6 * N * N), rim = new Map(); CH = new Float32Array(6 * N * N); HG = new Float32Array(CELLS);
  for (let i = 0; i < CELLS; i++) { const f = i / (GRID * GRID) | 0, v = (i / GRID | 0) % GRID, k = f * N * N + v * N + i % GRID; for (const c of [k, k + 1, k + N, k + N + 1]) { CH[c] += H[i]; n[c]++; } }
  for (let f = 0; f < 6; f++) for (let v = 0; v < N; v++) for (let u = 0; u < N; u += v % GRID ? GRID : 1) { const k = f * N * N + v * N + u, key = dirAt(f, u / GRID * 2 - 1, v / GRID * 2 - 1).map(a => Math.round(a * 3000)).join(); const e = rim.get(key); if (e) e.push(k); else rim.set(key, [k]); }
  for (const l of rim.values()) { let h = 0, m = 0; for (const k of l) { h += CH[k]; m += n[k]; } for (const k of l) { CH[k] = h; n[k] = m; } }
  for (let k = 0; k < CH.length; k++) CH[k] /= n[k];
  for (let i = 0; i < CELLS; i++) { const f = i / (GRID * GRID) | 0, v = (i / GRID | 0) % GRID, k = f * N * N + v * N + i % GRID; HG[i] = (CH[k] + CH[k + 1] + CH[k + N] + CH[k + N + 1]) / 4; }
  SIZE = Float32Array.from({ length: CELLS }, (_, i) => (dist(i, NB[i * 4]) + dist(i, NB[i * 4 + 1])) / 4); // 1 = Feld von 2 m
}
const mine3 = () => { try { const s = JSON.parse(mem.get('ozean-solo-3')); return [3, 4, 5].includes(s?.v) ? s : null; } catch { return null; } };
let crewPick = Math.max(1, Math.min(MAX_CREW, (!ONLINE && mine3()?.crew) || +mem.get('ozean-leute') || (ONLINE ? 2 : 1))), sizePick = (!ONLINE && mine3()) ? mine3().size || 1 : undefined; loadGrid(crewPick, sizePick);
const wet = i => H[i] < (S ? S.level : 0) - .01, surf = i => Math.max(HG[i], LEVEL);
function ground(x, y, z) { const [f, a, b] = locate(x, y, z), u = Math.max(0, Math.min(GRID - 1, Math.floor(a))), v = Math.max(0, Math.min(GRID - 1, Math.floor(b))), N = GRID + 1, k = f * N * N + v * N + u, s = Math.max(0, Math.min(1, a - u)), t = Math.max(0, Math.min(1, b - v)); return (CH[k] * (1 - s) + CH[k + 1] * s) * (1 - t) + (CH[k + N] * (1 - s) + CH[k + N + 1] * s) * t; }
let touch = matchMedia('(pointer:coarse)').matches;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), up = (i, v = V()) => v.fromArray(DIR, i * 3);
const P = { n: up(START), alt: LAND, vy: 0, f: V(0, 0, -1), s: V(1, 0, 0), pitch: -.12, ground: true, swim: false, c: START };

// ---------- Szene. Oberflächen und Teile: stil.js, Modelle: modelle.js, Sand, Meer und Himmel: natur.js
import { LOW, detail, mat, M, PAINT, GLOW, LEAFY, box, cyl, group, bake, geoOf, planks, barrel } from './stil.js';
import * as Mo from './modelle.js';
import * as Au from './ausbau.js';
import { pic, onPics } from './bilder.js';
import { U, landM, seaM, dome, HORIZON, skyLight, cloudM, daytime, murkColor } from './natur.js';
import { paint, free, cut } from './bild.js';
import * as Sim from './sim.js';
import { sway } from './kamera.js';
import { murk, drift } from './tauchen.js';
const R = new T.WebGLRenderer({ canvas: $('view'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.5 : 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), SKY = new T.Color(HORIZON), SPACE = new T.Color('#16233f'); scene.background = SKY.clone(); const fog = new T.Fog(HORIZON, 45, 260);
const cam = new T.PerspectiveCamera(72, 1, .05, 3000); scene.add(cam);
const hemi = new T.HemisphereLight('#cfeaff', '#e6bd8c', LOW ? 2.5 : 1.75); scene.add(hemi);
const sun = new T.DirectionalLight('#ffdfa8', 2.9); sun.castShadow = true; sun.shadow.mapSize.set(LOW ? 1024 : 2048, LOW ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); scene.add(sun, sun.target, dome); R.toneMapping = T.NeutralToneMapping;
const LOOK = { rich: mem.get('ozean-bild') ? mem.get('ozean-bild') === '1' : !LOW, blur: mem.get('ozean-blur') !== '0', move: mem.get('ozean-kamera') ? mem.get('ozean-kamera') === '1' : !matchMedia('(prefers-reduced-motion:reduce)').matches, step: 2 }; // step: 2 alles, 1 ohne Ecken und Strahlen, 0 ohne Nachbearbeitung
if (!LOW) { scene.environment = skyLight(R, V(.48, .84, .28).normalize()); scene.environmentIntensity = .5; }


// ---------- Lage auf der Kugel: y zeigt vom Mittelpunkt weg, -z zur Seite d des Feldes
const bx = V(), by = V(), bz = V(), q0 = V();
const side = (i, s, v = V()) => { up(NB[i * 4 + s], v).sub(up(i, q0)); return v.addScaledVector(q0, -v.dot(q0)).normalize(); };
function basis(i, d, h = HG[i], m = new T.Matrix4()) { up(i, by); side(i, d, bz).negate(); bx.crossVectors(by, bz); m.makeBasis(bx, by, bz); return m.setPosition(by.x * (RAD + h), by.y * (RAD + h), by.z * (RAD + h)); }
function place(g, i, d = 0, h) { const m = basis(i, d, h); g.quaternion.setFromRotationMatrix(m); g.position.setFromMatrixPosition(m); return g; }

// ---------- Planet: Boden, Meer und Deko hängen an der Größe der Welt und werden zusammen neu gebaut
let earth = new T.Group(), chunks = []; scene.add(earth);
const TINT = [[LAND, '#f6dfae'], [-.6, '#efcf98'], [-1.8, '#e6b47c'], [-5, '#e39a6a'], [-9, '#d97c6e'], [-13, '#b96f92'], [-17, '#8767a6'], [-20.5, '#5f5fa6'], [-DEPTH, '#44528f']].map(([h, c]) => [h, new T.Color(c)]);
const tint = (h, k) => { let n = 0; while (n < TINT.length - 2 && h < TINT[n + 1][0]) n++; const [a, A] = TINT[n], [b, B] = TINT[n + 1]; return k.copy(A).lerp(B, Math.max(0, Math.min(1, (a - h) / (a - b)))); };
// Ein Würfelkugel-Netz: n Felder je Kante, Ausschnitt ab (u0, v0) mit w x w Feldern
function patch(f, n, u0, v0, w, radius, color) {
  const N = w + 1, pos = new Float32Array(N * N * 3), idx = new (N * N > 65535 ? Uint32Array : Uint16Array)(w * w * 6), col = color && new Uint8Array(N * N * 3), k = new T.Color();
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const o = (v * N + u) * 3, d = dirAt(f, (u0 + u) / n * 2 - 1, (v0 + v) / n * 2 - 1), h = radius(u0 + u, v0 + v); pos[o] = d[0] * h; pos[o + 1] = d[1] * h; pos[o + 2] = d[2] * h; if (col) { color(u0 + u, v0 + v, k); col[o] = k.r * 255; col[o + 1] = k.g * 255; col[o + 2] = k.b * 255; } }
  const a = V().fromArray(pos, 0), b = V().fromArray(pos, 3), c = V().fromArray(pos, N * 3), out = b.sub(a).cross(c.sub(a)).dot(a) > 0;
  for (let v = 0, q = 0; v < w; v++) for (let u = 0; u < w; u++) { const i = v * N + u, t = out ? [i, i + 1, i + N + 1, i, i + N + 1, i + N] : [i, i + N + 1, i + 1, i, i + N, i + N + 1]; for (const x of t) idx[q++] = x; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new T.BufferAttribute(col, 3, true)); g.setIndex(new T.BufferAttribute(idx, 1)); return g;
}
// Normalen aus dem ganzen Gelände statt aus dem Ausschnitt, sonst sieht man die Ränder
function smooth(g, f, u0, v0, w) { const a = g.attributes.position, n = new Float32Array(a.count * 3), N = w + 1, e = .9 / GRID, q = (x, y) => { const d = dirAt(f, x, y), r = RAD + ground(...d); return V(d[0] * r, d[1] * r, d[2] * r); }; for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const x = (u0 + u) / GRID * 2 - 1, y = (v0 + v) / GRID * 2 - 1, k = q(x + e, y).sub(q(x - e, y)).cross(q(x, y + e).sub(q(x, y - e))).normalize(); if (k.dot(by.fromBufferAttribute(a, v * N + u)) < 0) k.negate(); k.toArray(n, (v * N + u) * 3); } g.setAttribute('normal', new T.BufferAttribute(n, 3)); }
function buildLand() {
  const N = GRID + 1, parts = Math.ceil(GRID / 26); chunks = [];
  for (let f = 0; f < 6; f++) for (let a = 0; a < parts; a++) for (let b = 0; b < parts; b++) {
    const u0 = Math.round(a * GRID / parts), v0 = Math.round(b * GRID / parts), w = Math.max(Math.round((a + 1) * GRID / parts) - u0, Math.round((b + 1) * GRID / parts) - v0), h = (u, v) => CH[f * N * N + v * N + u];
    const uu = Math.min(u0, GRID - w), vv = Math.min(v0, GRID - w), m = new T.Mesh(patch(f, GRID, uu, vv, w, (u, v) => RAD + h(u, v), (u, v, k) => tint(h(u, v), k)), landM); m.receiveShadow = true; m.castShadow = !LOW; smooth(m.geometry, f, uu, vv, w); earth.add(m); m.geometry.computeBoundingSphere(); m.userData.n = m.geometry.boundingSphere.center.clone().normalize(); chunks.push(m);
  }
}
// ---------- Wasser: ein einziger Spiegel rund um die Kugel, der als Ganzes sinkt
const seaU = { t: U.uT, r: { set value(v) { U.uR.value = RAD; U.uLevel.value = v - RAD; } } };
let seas = [];
function buildSea() { const n = Math.round(GRID * (LOW ? .5 : .7) / 3) * 3, w = n / 3; seas = []; for (let f = 0; f < 6; f++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const m = new T.Mesh(patch(f, n, a * w, b * w, w, () => 1), seaM), g = m.geometry.attributes.position, d = new Float32Array(g.count); for (let i = 0; i < d.length; i++) d[i] = ground(g.getX(i), g.getY(i), g.getZ(i)); m.geometry.setAttribute('ground', new T.BufferAttribute(d, 1)); m.frustumCulled = false; m.renderOrder = 2; m.geometry.computeBoundingSphere(); m.userData.n = m.geometry.boundingSphere.center.clone().normalize(); earth.add(m); seas.push(m); } }

// ---------- Deko (verschwindet, wo gebaut wird)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const deco = new Map(); let crowds = []; // Feld -> Deko-Stück, damit es verschwindet, wo gebaut wird
// Viele gleiche Stücke auf einmal zeichnen: nah mit allen Ecken und Schatten, fern einfacher, hinter dem Horizont gar nicht
function crowd(make, cells, size = () => 1, shade = false, glow = false) {
  if (!cells.length) return; const k = crowds.length, [hi, lo] = [true, false].map(d => { detail.hi = d; Mo.reseed(7 + k); const m = new T.InstancedMesh(geoOf(make()), glow ? GLOW : make === Mo.palm || make === Mo.bush ? LEAFY : PAINT, cells.length); m.castShadow = shade && d; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; earth.add(m); return m; }); detail.hi = true;
  crowds.push({ hi, lo, l: cells.map(c => { const q = basis(c, rnd() * 4 | 0, HG[c], new T.Matrix4()), z = size(c), e = { n: up(c), q, gone: false }; q.scale(V(z, z, z)); deco.set(c, e); return e; }) });
}
let decoAt = '', litter = [];
// Kleinkram am Boden, nur rund um den Spieler. Was wo liegt, hängt allein vom Feld ab, jeder sieht also dasselbe
function buildLitter() { const n = LOW ? 260 : 900; litter = ['grass', 'pebble', 'shell', 'weed', 'twig'].map(k => { detail.hi = false; const m = new T.InstancedMesh(geoOf(group(Mo.LITTER[k]())), k === 'grass' || k === 'weed' ? LEAFY : PAINT, k === 'grass' && !LOW ? 1600 : n); detail.hi = true; m.count = 0; m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, new T.Color()); earth.add(m); return m; }); }
const LC = [['#ffffff', '#e9ffc9', '#fff0b0'], ['#ffffff', '#d8c8bb', '#a9b4bb'], ['#ffffff', '#ffc9bd', '#ffe3a8', '#d9c4ff'], ['#c98a72', '#b39a5e', '#9c6a86'], ['#ffffff']], lq = new T.Quaternion(), lk = new T.Color();
function drawLitter() {
  for (const m of litter) m.count = 0; const R = LOW ? 11 : 26, seen = new Set([P.c]), q = [P.c];
  for (let a = 0; a < q.length; a++) { const c = q[a]; for (let s = 0; s < 4; s++) { const j = NB[c * 4 + s]; if (!seen.has(j)) { seen.add(j); if (dist(j, P.c) < R) q.push(j); } }
    if (layout.has(c) || isOffice(c)) continue; let z = (c * 48271 + 11) % 2147483647; const r = () => (z = z * 16807 % 2147483647) / 2147483647; r(); const h = HG[c], clump = r() < (h > .25 ? .34 : .2), n = clump ? h > .25 ? 6 : 4 : r() < .5 ? 1 : 0, kind = h > .25 ? clump ? 0 : [1, 2, 4, 0][r() * 4 | 0] : clump ? r() < .55 ? 3 : 1 : [1, 2, 2, 4][r() * 4 | 0];
    for (let i = 0; i < n; i++) { const m = litter[kind], e = clump ? .7 : 1.6, d = up(c).multiplyScalar(RAD); if (m.count >= m.instanceMatrix.count) break; D.matrix.copy(basis(c, 0)); D.matrix.elements[12] = D.matrix.elements[13] = D.matrix.elements[14] = 0; d.add(V((r() - .5) * e, 0, (r() - .5) * e).applyMatrix4(D.matrix)).normalize();
      const g = ground(d.x, d.y, d.z), k = (.7 + r() * .7) * (kind === 3 && g < LEVEL ? 1.7 : 1) * Math.min(1, (R + 1 - dist(c, P.c)) / 5); lq.setFromUnitVectors(Y, d); D.position.copy(d).multiplyScalar(RAD + g); D.quaternion.setFromAxisAngle(Y, r() * 6.3).premultiply(lq); D.scale.setScalar(k); D.updateMatrix(); m.setMatrixAt(m.count, D.matrix); const L = LC[kind]; m.setColorAt(m.count++, lk.set(L[r() * L.length | 0])); } }
  flushI(...litter);
}
function drawDeco() { const far = !playing || globe, key = far ? 'f' : P.c + '', n = Math.cos((LOW ? 16 : 32) / RAD), c = Math.cos(Math.min(1.5, 90 / RAD)); if (key === decoAt) return; decoAt = key; if (far) for (const m of litter) m.count = 0; else drawLitter(); for (const g of crowds) { g.hi.count = g.lo.count = 0; for (const e of g.l) { const d = far ? .99 * c + .01 * n : e.n.dot(P.n); if (e.gone || d < c) continue; const m = d > n ? g.hi : g.lo; m.setMatrixAt(m.count++, e.q); } g.hi.instanceMatrix.needsUpdate = g.lo.instanceMatrix.needsUpdate = true; } }
const ring = (m, a) => { const d = V(Math.sin(m / RAD) * Math.cos(a), Math.cos(m / RAD), Math.sin(m / RAD) * Math.sin(a)); return cellAt(d.x, d.y, d.z); };
function buildDeco() { // je tiefer, desto seltsamer
  deco.clear(); crowds = []; decoAt = ''; seed = 7; const l = { palm: [], bush: [], star: [], rock: [], coral0: [], coral1: [], coral2: [], ruin: [], house: [], lamp: [], wreck: [], whale: [] };
  for (let i = 0; i < CELLS; i++) { const r = rnd(), h = -HG[i] / DEPTH; if (dist(i, START) < 7 || dist(i, OFFICE) < 7) continue; if (H[i] > 0) { if (r < .05) l.palm.push(i); else if (r < .065) l.rock.push(i); else if (r < .085) l.star.push(i); else if (r < .125) l.bush.push(i); } else if (r < .003) l.rock.push(i); else if (h > .06 && h < .32) { if (r < .02) l['coral' + i % 3].push(i); } else if (h > .5 && h < .74) { if (r < .006) l.ruin.push(i); else if (r < .01) l.house.push(i); } else if (h > .74) { if (r < .02) l.lamp.push(i); } if (r > .9988 && h > .28 && h < .52) l.wreck.push(i); if (r > .9996 && h > .2 && h < .9 && r < .9998) l.whale.push(i); }
  const any = a => () => a + rnd() * .5; crowd(Mo.palm, l.palm, any(.8), true); crowd(Mo.star, l.star); crowd(Mo.rock, l.rock, any(.7)); crowd(Mo.bush, l.bush, any(.8)); for (const k of [0, 1, 2]) crowd(() => Mo.coral([M.coral, M.pink, M.yellow][k]), l['coral' + k], any(.9)); crowd(Mo.ruin, l.ruin, any(1), true); crowd(Mo.house, l.house, any(1), true); crowd(Mo.lamp, l.lamp, any(1), false, true); crowd(Mo.wreck, l.wreck, any(.9), true); crowd(Mo.whale, l.whale, any(.9), true); crowd(Mo.plug, [ring(RAD * Math.PI - .5, 0)], () => 1, true);
  for (const [u, v, d] of [[-5, -2, 1], [-6, 2, 0]]) { const o = bake(Mo.umbrella()); place(o, at(2, GRID / 2 + u, GRID / 2 + v), d); earth.add(o); }
}
const float = [];
function buildFloat() {
float.length = 0; for (let i = 0, k = 0; k < 60 && i < 900; i++) { // treibt auf dem Wasser und bleibt liegen, wenn es weg ist
  const c = ring(k < 22 ? 30 + rnd() * 22 : 45 + rnd() * (RAD * 2.2), rnd() * 6.28); if (H[c] > -.9) continue; const t = k++ % 5; let o;
  if (k % 30 === 3) { o = Mo.duck(); o.scale.setScalar(1.5); } else if (t < 2) { o = barrel([M.blue, M.rustY, M.red][k % 3], -.43); o.rotation.z = 1.45; } else if (t === 2) { o = Mo.crate(); o.scale.setScalar(1.4); o.position.y = -.3; } else o = planks(1.1 + rnd(), 2.4, 0, 3, .12, k);
  const g = bake(group(o)); place(g, c, k % 4, 0); earth.add(g); float.push({ g, c, p: rnd() * 6, q: g.quaternion.clone(), h: 0 });
}
}
let sky = group();
function buildSky() {
  sky = group(); earth.add(sky); { const cm = cloudM; for (let i = 0; i < 60; i++) { const n = 6 + rnd() * 5 | 0, big = 1 + rnd() * .9, P = []; for (let k = 0; k < n; k++) { const t = n > 1 ? k / (n - 1) * 2 - 1 : 0, r = (3.4 - Math.abs(t) * 1.7 + rnd() * 1.1) * big, b = new T.IcosahedronGeometry(r, LOW ? 1 : 2), x = t * n * 1.05 * big, y = (rnd() * 1.4 + (k % 2) * 1.5 * (1 - Math.abs(t))) * big, z = (rnd() - .5) * 4 * big, a = b.attributes.position; for (let v = 0; v < a.count; v++) { const w = a.getY(v) * .8 + y; a.setXYZ(v, a.getX(v) + x, w < -.6 * big ? -.6 * big + (w + .6 * big) * .22 : w, a.getZ(v) + z); } P.push(b); } const q = new T.BufferGeometry(); for (const k of ['position', 'normal']) { const l = P.map(b => b.attributes[k].array), o = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let w = 0; for (const a of l) { o.set(a, w); w += a.length; } q.setAttribute(k, new T.BufferAttribute(o, 3)); } const c = new T.Mesh(q, cm); const g = Math.acos(1 - 2 * (i + .5) / 60), a = i * 2.4; c.position.setFromSphericalCoords(RAD + 24 + rnd() * 14, g, a); c.quaternion.setFromUnitVectors(V(0, 1, 0), c.position.clone().normalize()); sky.add(c); } }
}
const gulls = [0, 1, 2, 3].map(i => { const g = bake(Mo.gull()), { L, Q } = g.userData; bake(L); bake(Q); scene.add(g); return { g, L, Q, i }; });
const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 900 }, () => V(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(1600).toArray()).flat(), 3)), new T.PointsMaterial({ color: '#fff3d6', size: 2.2, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false })); stars.frustumCulled = false; stars.renderOrder = -9; scene.add(stars);

const label = Mo.label, office = () => { const g = place(Mo.office(), OFFICE, 2); earth.add(g); return g; }; // Bretterbude, die das Wasser kauft
let kiosk; document.fonts?.load('80px "Lilita One"').then(() => { Mo.freshSigns(); }).catch(() => {});
let built = 0;
function buildPlanet(crew, size) {
  if (sizeOf(crew, size) === built) return false; built = sizeOf(crew, size); if (GRID !== built) loadGrid(crew, size);
  scene.remove(earth); earth.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); earth = new T.Group(); scene.add(earth);
  buildLand(); buildSea(); buildLitter(); buildDeco(); buildFloat(); buildSky(); kiosk = office(); findShore(); return true;
}

// ---------- Gebäude
const waterColor = v => v <= 0 ? '#e8eef0' : v < 1.1 ? '#1d5c94' : v < 2.4 ? '#2fa8ea' : v < 3.9 ? '#9fe6ff' : v < 6.4 ? '#d8f6ff' : v < 10.5 ? '#ff9a3c' : v < 16 ? '#ff5f7a' : '#ffd84d'; // trüb, gefiltert, entsalzt, Sprudel, Limo, Flasche
const { MAKE, MOVE, arrow, strawModel, pailModel } = Mo;

onPics(() => { if (playing && S) hud(); }); // Bilder kommen nach und nach, siehe bilder.js

const inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.count = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.setColorAt(0, new T.Color()); scene.add(o); return o; };
const MAXI = 6000, white = mat('#ffffff'), part = (f, n = MAXI) => { detail.hi = !LOW; const m = inst(geoOf(f()), PAINT, n); detail.hi = true; return m; };
const PIPES = { hubs: part(() => Au.hubPart(0)), feet: part(() => Au.footPart(0)), arms: part(() => Au.armPart(0), MAXI * 3), glass: part(() => group(Au.glassPart(0))), bends: part(() => Au.bendPart(0)), cages: part(() => Au.cagePart(0)), stubs: part(() => group(Au.stubPart(0))), belts: part(() => Au.beltLv(0)) }, { hubs, feet, arms, glass, bends, cages, stubs, belts } = PIPES, chev = part(() => group(arrow(white, 0))), crates = part(Mo.crate), posts = part(Mo.postPart, 300), hoses = inst(new T.CylinderGeometry(.09, .09, 1, 6), mat('#ffffff'), 2400);
// Rohre und Bänder bekommen mit jeder Stufe eine neue Form, die Stücke selbst bleiben liegen
let pipeLv = 0, beltLv = 0; const reshape = (m, f) => { detail.hi = !LOW; m.geometry.dispose(); m.geometry = geoOf(group(f())); detail.hi = true; };
function dress() { const p = Au.step(S.up, 'pipe'), b = Au.step(S.up, 'mach'); if (p !== pipeLv) { pipeLv = p; reshape(hubs, () => Au.hubPart(p)); reshape(feet, () => Au.footPart(p)); reshape(arms, () => Au.armPart(p)); reshape(glass, () => Au.glassPart(p)); reshape(bends, () => Au.bendPart(p)); reshape(cages, () => Au.cagePart(p)); reshape(stubs, () => Au.stubPart(p)); } if (b !== beltLv) { beltLv = b; reshape(belts, () => Au.beltLv(b)); } }
// Maschinen: je Sorte ein Satz Netze für nah und fern, alle Stücke auf einmal gezeichnet. Nur nahe Maschinen bewegen sich und werfen Schatten
const FLEET = {}, grow = (m, n) => { if (n <= m.instanceMatrix.count) return m; const o = inst(m.geometry, m.material, n * 2); o.castShadow = m.castShadow; scene.remove(m); m.dispose(); return o; };
function fleet(t) {
  if (FLEET[t]) return FLEET[t]; const lv = Au.levelOf(t, S?.up), sets = [true, false].map(hi => { detail.hi = hi; const g = bake(MAKE[t](lv)), mv = g.userData, l = [], add = (o, k, far) => { const m = inst(o.geometry, o.material, 16); m.castShadow = far; l.push({ m, k, o: k ? mv[k] : o }); }; for (const o of g.children) if (!Object.values(mv).includes(o)) o.traverse(c => { if (c.isMesh) { c.updateWorldMatrix(true, false); c.matrix.copy(c.matrixWorld); add(c, '', hi); } }); for (const k in mv) { bake(mv[k]); add(mv[k].children.at(-1), k, hi); } return l; }); detail.hi = true;
  sets.lv = lv; return FLEET[t] = sets;
}
// Kommt das Gerät nicht hinterher, wird etwas gröber gezeichnet, nie unter einem Bildpunkt je CSS-Pixel
let slow = 0; function pace(dt) { slow = Math.max(0, slow + (dt > .024 ? dt : -dt)); if (slow < 2) return; slow = 0; if (LOOK.lock) return; const r = R.getPixelRatio(); if (LOOK.rich && LOOK.step === 2) LOOK.step = 1; else if (r > 1) R.setPixelRatio(Math.max(1, r - .25)); else if (LOOK.rich && LOOK.step) { LOOK.step = 0; free(); } }
// Licht nach Sonnenstand. sunDir(Sekunden) kommt aus sim.js; ohne sie steht die Sonne immer schräg über dem Spieler
LOOK.sun = Sim.sunDir || null; const sunV = V(), cDay = new T.Color('#ffe0ad'), cLow = new T.Color('#ff9a55'), cMoon = new T.Color('#9fc0ff'), hDay = new T.Color('#cfeaff'), hNight = new T.Color('#6f96d4'), gDay = new T.Color('#e6bd8c'), gNight = new T.Color('#4a5f8a');
function daylight(far) {
  const real = LOOK.sun && playing && S; if (real) { const d = LOOK.sun(S.time); if (Array.isArray(d)) sunV.fromArray(d); else sunV.copy(d); } else if (far) return void (daytime(1), sun.color.copy(cDay), sun.intensity = 2.9, hemi.color.copy(hDay), hemi.intensity = LOW ? 2.5 : 1.75, stars.material.opacity = 1);
  if (far) { daytime(1); sun.position.copy(sunV).multiplyScalar(RAD * 3); U.uSun.value.copy(sunV); sun.color.copy(cDay); sun.intensity = 3.4; hemi.intensity = .55; scene.environmentIntensity = .06; stars.material.opacity = 1; cloudM.emissiveIntensity = .12; return; }
  if (!real) sunV.copy(U.uSun.value); const e = sunV.dot(P.n), { day, dusk } = daytime(e), moon = e < -.06, k = moon ? T.MathUtils.smoothstep(-e, .06, .2) : T.MathUtils.smoothstep(e, -.06, .16), to = V().copy(sunV);
  if (moon) to.copy(sunV).negate().addScaledVector(P.n, .4).normalize(); else if (e < .16) to.addScaledVector(P.n, .16 - e).normalize(); // flachstes Licht, damit Schatten nicht endlos werden
  sun.position.copy(sun.target.position).addScaledVector(to, 76); U.uSun.value.copy(sunV); sun.color.copy(moon ? cMoon : cDay); if (!moon) sun.color.lerp(cLow, dusk * .8); sun.intensity = k * (moon ? 1.1 : LOW ? 3.1 : 4.1);
  hemi.color.copy(hNight).lerp(hDay, day); hemi.groundColor.copy(gNight).lerp(gDay, day); hemi.intensity = (LOW ? 2.2 : .75) * (.64 + .36 * day); scene.environmentIntensity = .12 + .7 * day; fog.color.copy(U.uHor.value); scene.background.copy(U.uHor.value); cloudM.emissiveIntensity = .08 + .47 * day; stars.visible = day < .8; stars.material.opacity = 1 - day;
}
const murkLight = new T.Color(); let deep = 0, heads = []; const isWet = () => deep > 0; scene.add(...murk); // deep: wie weit die Kamera unter Wasser ist
function dive(far) { deep = far ? 0 : Math.max(0, RAD + LEVEL - cam.position.length()); if (!deep) { fog.near = 45; fog.far = 260; return; } murkColor(deep, fog.color); scene.background.copy(fog.color); fog.near = .5; fog.far = 30 - Math.min(10, deep * .7); dome.visible = false; stars.visible = false; sun.intensity *= Math.max(.25, .8 - deep * .05); }
const post = () => LOOK.rich && LOOK.step > 0, pan = V(), lastN = V(), lastF = V(); let lastPitch = 0;
function liven(dt) { // wie schnell und wohin sich der Kopf gerade bewegt
  const right = V().crossVectors(P.f, P.n), d = pan.copy(P.n).sub(lastN).multiplyScalar(RAD), m = d.length(), side = m > .001 ? d.dot(right) / m : 0, yaw = -lastF.dot(right), jump = m > 3; lastN.copy(P.n); lastF.copy(P.f); const pitch = P.pitch - lastPitch; lastPitch = P.pitch; if (jump) cut();
  sway(cam, hand, dt, { v: jump || !dt ? 0 : Math.min(20, m / dt), side, run: key.ShiftLeft || stick.run, swim: P.swim, ground: P.ground, vy: P.vy, use: use > 0, yaw: jump ? 0 : yaw, pitch }, LOOK.move ? LOW ? .6 : 1 : 0, aspect() < 1 ? 86 : 72);
}
const NEAR = LOW ? 9 : 22;
function drawMachines() {
  for (const t in FLEET) if (FLEET[t].lv !== Au.levelOf(t, S?.up)) { for (const l of FLEET[t]) for (const e of l) { scene.remove(e.m); e.m.geometry.dispose(); e.m.dispose(); } delete FLEET[t]; for (const m of machines.values()) if (m.t === t) m.s = .55; } // neue Stufe, neues Aussehen
  for (const t in FLEET) for (const l of FLEET[t]) for (const e of l) e.m.count = 0; const far = !playing || globe, c = Math.cos(Math.min(1.5, 85 / RAD));
  for (const m of machines.values()) { if (m.t === 'camel') walkCamel(m, camelT, up, dist, ground, RAD, LEVEL, S.up); const d = m.up.dot(P.n); if (!far && d < c) { m.warn.visible = false; continue; } const near = !far && Math.acos(Math.min(1, d)) * RAD < NEAR, s = m.s * SIZE[m.i] * (m.t === 'camel' ? 1 : 1 + .012 * Au.levelOf(m.t, S?.up)); D.matrix.copy(m.m); D.matrix.scale(bx.set(s, s, s)); m.warn.visible = m.bad;
    for (const e of fleet(m.t)[near ? 0 : 1]) { e.m = grow(e.m, e.m.count + 1); if (e.k) { MOVE[m.t][e.k](e.o, near || m.t === 'camel' ? m.run : 0, m.b); e.o.updateMatrix(); } e.m.setMatrixAt(e.m.count, X4.multiplyMatrices(D.matrix, e.o.matrix)); e.m.setColorAt(e.m.count++, K.set('#ffffff')); } }
  for (const t in FLEET) for (const l of FLEET[t]) flushI(...l.map(e => e.m).filter(m => m.count));
}
const warnT = label('!', null, '#ff5a4e', 128, 128, 120), machines = new Map(), D = new T.Object3D(), K = new T.Color(), X4 = new T.Matrix4();
const setM = (m, b, x, y, z, rx, sx, sy, sz, c) => { if (m.count >= m.instanceMatrix.count) return; D.position.set(x, y, z); D.rotation.set(rx, 0, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(m.count, b ? X4.multiplyMatrices(b, D.matrix) : D.matrix); m.setColorAt(m.count++, K.set(c)); };
const flushI = (...l) => { for (const m of l) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
const Y = V(0, 1, 0), tube = (m, a, b, c, r = 1, more = .05) => { if (m.count >= m.instanceMatrix.count) return; const d = b.clone().sub(a), l = d.length(); D.position.copy(a).addScaledVector(d, .5); D.quaternion.setFromUnitVectors(Y, d.divideScalar(l || 1)); D.scale.set(r, l + more, r); D.updateMatrix(); m.setMatrixAt(m.count, D.matrix); m.setColorAt(m.count++, K.set(c)); };
const isSink = i => isOffice(i) || layout.get(i)?.t === 'station';
const joins = (i, s) => { const j = NB[i * 4 + s], k = BACK[i * 4 + s]; if (isSink(j)) return true; const b = layout.get(j); if (!b || b.t === 'belt') return false; return !!port(b, k); };
const spot = (i, h) => up(i).multiplyScalar(RAD + h);
let beltRun = [], camelT = 0; const wires = makeWires(inst, tube), CALM = ['ok', 'full', 'slow', 'weak', 'fill', 'flow', 'load', 'give', 'night', 'alone'];
function drawLayout(l) {
  layout = new Map(l.map(([i, t, d, q, v, s, cap, to = -1, f = 1]) => [i, { i, t, d, q, v, s, cap, to, f, pow: powered({ t }, BUILD[t]) }]));
  dress(); const all = [hubs, feet, arms, glass, bends, cages, stubs, belts, chev, posts]; for (const m of all) m.count = 0; beltRun = [];
  for (const [i, e] of deco) { const gone = layout.has(i); if (gone !== e.gone) { e.gone = gone; decoAt = ''; } }
  for (const [i, m] of machines) { const b = layout.get(i); if (!b || b.t !== m.t) { scene.remove(m.warn); m.warn.material.dispose(); machines.delete(i); } }
  for (const b of layout.values()) {
    const i = b.i, z = SIZE[i];
    if (b.t === 'pipe') {
      const c = waterColor(b.q > .001 ? b.v : 0), on = [0, 1, 2, 3].filter(s => joins(i, s)), two = on.length === 2, flat = two && on[1] - on[0] === 2, turn = two && !flat, see = flat && (i % GRID + (i / GRID | 0)) % 3 === 0, ax = flat ? on[0] : 0, big = b.f === 2, w = big ? '#ffc98a' : '#ffffff', R = big ? 1.55 : 1; let from = 0;
      if (see) { from = Au.GLASS; const m = basis(i, ax), A = spot(i, HG[i] + .45), z = side(i, ax).multiplyScalar(from); setM(cages, m, 0, .45, 0, 0, R, R, 1, w); tube(glass, A.clone().sub(z), A.add(z), c, R, 0); }
      else if (turn) { from = Au.BEND; const [s, n] = on, m = basis(i, s), ok = side(i, n).dot(bx) > 0; setM(bends, ok ? m : basis(i, n), 0, .45, 0, 0, 1, R, 1, w); }
      else if (!flat) setM(hubs, basis(i, 0), 0, .45, 0, 0, R, R, R, w);
      if (flat && !see || turn) setM(feet, basis(i, flat ? on[0] : on[0]), 0, 0, turn ? -.62 : 0, 0, 1, 1, 1, w); else for (const s of on) setM(feet, basis(i, s), 0, 0, -.6, 0, 1, 1, 1, w);
      for (const s of on) { const j = NB[i * 4 + s], h = HG[j], mid = up(i).add(up(j)).normalize(), a = spot(i, HG[i] + .45), e = mid.multiplyScalar(RAD + .45 + (isOffice(j) ? HG[i] : layout.get(j)?.t === 'pipe' ? (HG[i] + h) / 2 : h)); if (from) a.addScaledVector(e.clone().sub(a).normalize(), from); tube(arms, a, e, w, R, 0); const t = layout.get(j)?.t; if (t && t !== 'pipe' && t !== 'valve') tube(stubs, e, e.clone().lerp(spot(j, h + .45), t === 'tower' ? .9 : .55), w, R, 0); }
    } else if (b.t === 'belt') {
      const m = basis(i, b.d); setM(belts, m, 0, 0, 0, 0, z, 1, z, b.s === 'end' ? '#e08a80' : '#ffffff'); setM(chev, m, 0, .61, 0, 0, 1, 1, 1, '#ffc933');
      if (b.q > .001) { const j = NB[i * 4 + b.d]; beltRun.push({ a: spot(i, HG[i] + .6), b: spot(j, (isOffice(j) ? HG[i] : HG[j]) + .6), m, c: waterColor(b.v) }); }
    } else {
      let m = machines.get(i);
      if (!m) { m = { t: b.t, i, m: new T.Matrix4(), up: up(i), run: i * 1.7 % 60, warn: new T.Sprite(new T.SpriteMaterial({ map: warnT })), s: .1 }; scene.add(m.warn); machines.set(i, m); }
      if (b.t === 'camel') setM(posts, basis(i, b.d), 0, 0, 0, 0, 1, 1, 1, '#ffffff'); if (b.t !== 'camel' || b.to < 0) { basis(i, b.d, HG[i], m.m); up(i, m.up); } m.b = b; m.bad = !CALM.includes(b.s);
    }
  }
  flushI(...all); wires({ dist }, layout, (i, h) => spot(i, HG[i] + h), ground, GRID);
}
// Saugschläuche: von jeder Pumpe zu dem nassen Feld, aus dem sie gerade saugt
let hoseAt = 0;
function drawHoses(now) {
  if (now - hoseAt < 400) return; hoseAt = now; hoses.count = 0; const hl = Au.step(S?.up, 'hose');
  for (const m of machines.values()) if (PUMPS[m.t] && m.b.to >= 0 && m.b.s !== 'dry') { const a = up(m.i), b = up(m.b.to), n = 12; let p = spot(m.i, HG[m.i] + .5); for (let k = 1; k <= n; k++) { const v = a.clone().lerp(b, k / n).normalize(), q = v.multiplyScalar(RAD + (k === n ? LEVEL - .2 : Math.max(ground(v.x, v.y, v.z), LEVEL) + .12)); tube(hoses, p, q, Au.hoseC(hl, k), Au.hoseR(hl) * (m.t === 'giga' ? 3 : m.t === 'big' ? 2 : 1)); p = q; } }
  flushI(hoses);
}
const STATE = { ok: 'Läuft', full: 'Voll ausgelastet', slow: 'Läuft gebremst, dahinter ist zu wenig Platz', dry: 'Trocken. Setz sie näher ans Wasser oder kauf längere Schläuche', nopipe: 'Kein Abfluss. Leg ein Rohr zur Ausleerstation', blocked: 'Staut sich. Prüf das Rohr am Ausgang', nosrc: 'Leer. Hier fließt kein Wasser hinein', srcoff: 'Leer. Die Pumpen oder Maschinen davor laufen gerade nicht', open: 'Staut sich. Das Rohr führt zu keiner Maschine und nicht zur Ausleerstation', nextpower: 'Staut sich. Eine Maschine dahinter hat keinen Strom', nextbelt: 'Staut sich. Dem Abfüller dahinter fehlt das Band zur Ausleerstation', nextout: 'Staut sich. Die Maschine dahinter wird ihr Wasser nicht los. Prüf das Rohr an ihrem Ausgang', pipecap: 'Rohrnetz ist voll. Zieh eine Hauptleitung darüber, kauf dickere Rohre oder bau ein zweites Netz', nobelt: 'Kein Band bis zur Ausleerstation', noinput: 'Es kommt kein Wasser an', dirty: 'Hier fehlt die Stufe davor', loop: 'Ein- und Ausgang hängen am selben Rohr, so mischt sich das Wasser wieder. Trenne die Rohre', nopower: 'Kein Strom. Stell einen Strommast in die Nähe und verbinde ihn mit einer Stromquelle', weak: 'Zu wenig Strom, läuft langsamer', nostation: 'Keine Ausleerstation in der Nähe', fill: 'Füllt sich', flow: 'Läuft leer', load: 'Lädt', give: 'Gibt Strom ab', night: 'Hier ist gerade Nacht', alone: 'Noch nichts angeschlossen', end: 'Endet im Nichts. Muss bis zur Ausleerstation führen' };

// ---------- Mitspieler
const avatars = new Map();
function avatar(id, name) { const a = Mo.avatar(id, name); scene.add(a.g); return { ...a, to: null, name }; }
function syncPeers(list) {
  peers = list; const seen = new Set();
  for (const [id, name, p, f, straw, use, mouth, full, pail] of list) { if (id === me || !p) continue; seen.add(id); let a = avatars.get(id); if (!a) avatars.set(id, a = avatar(id, name)); const fresh = !a.to; a.to = { p: V(...p), f: V(...f), straw, use, mouth, full, pail }; if (fresh) a.g.position.copy(a.to.p); }
  for (const [id, a] of avatars) if (!seen.has(id)) { scene.remove(a.g); avatars.delete(id); }
}

// ---------- Werkzeug in der Hand
const hand = new T.Group(); cam.add(hand); let handKey = '';
function holdTool(k) {
  const id = k + (G[k] ?? ''); if (id === handKey) return; handKey = id; hand.clear(); let g = null;
  if (k === 'straw') { g = strawModel(G.straw); g.scale.setScalar(.4); g.position.set(.3, -.27, -.55); g.rotation.set(1.05, .25, .1); }
  else if (k === 'pail' && G.pail) { g = pailModel(G.pail); g.scale.setScalar(G.pail < 3 ? .42 : .36); g.position.set(.42, -.62, -.95); g.rotation.set(.25, .3, 0); }
  else if (k === 'hammer') { g = MAKE.hammer(); g.scale.setScalar(.3); g.position.set(.4, -.55, -.8); g.rotation.y = 1.2; }
  else if (BUILD[k] && has(k)) { g = MAKE[k](); g.scale.setScalar(.15); g.position.set(.42, -.46, -.9); g.rotation.y = .5; }
  if (g) { const a = Mo.LITTER.hand(k, G[k]); bake(a); a.traverse(o => { o.castShadow = o.receiveShadow = false; }); if (a.children.length) hand.add(a); bake(g); g.traverse(o => { o.castShadow = o.receiveShadow = false; }); hand.add(g); }
}
const drops = inst(new T.IcosahedronGeometry(.045, 0), mat('#4fdcef', { roughness: .2 }), 60); drops.castShadow = false;

// ---------- Verbindung: Server oder Solo im selben Code
let send = () => {}, solo = null, emptying = 0, pend = null;
const gear = g => {
  if (g.m + g.p < G.m + G.p - .001) { const n = performance.now(); if (n - emptying > 800) { play('dump'); play('coin', { delay: .7 }); } emptying = n; }
  if ((g.m >= holds(g) - .01 && G.m < holds(G) - .01) || (g.pail && g.pail === G.pail && g.p >= PAILS[g.pail].v - .01 && G.p < PAILS[G.pail].v - .01)) play('full');
  G = g;
};
const handle = m => {
  if (m.k === 'hi' && m.build && window.BUILD_ID && m.build !== window.BUILD_ID && once.get('ozean-neu') !== m.build) { once.set('ozean-neu', m.build); once.set('ozean-weiter', '1'); closed = true; location.reload(); return; } // Update auf dem Server: neue Version holen
  if (m.k === 'hi') { me = m.id; S = m.s; G = m.g; if (buildPlanet(S.crew, S.size) || first) { LEVEL = S.level; home(); } first = false; drawLayout(m.l); hud(); }
  else if (m.k === 's') { S = m.s; if (m.p) syncPeers(m.p); }
  else if (m.k === 'g') gear(m.g);
  else if (m.k === 'l') { const n = layout.size; drawLayout(m.l); if (layout.size > n && performance.now() - placedAt < 1500) play('build', { vary: .1 }); }
  else if (m.k === 'no') toast(m.t, 1);
  else if (m.k === 'e') for (const e of m.e) { const w = ONLINE ? e.who + ': ' : ''; if (e.k === 'done') finish(); else if (e.k === 'goal') { toast(`Ziel geschafft: ${e.n}. Dafür gibt es ${euro(e.r)}`, 0, 6000); play('unlock', { gap: 1500 }); } else if (e.k === 'join') toast(e.who + ' ist da'); else if (e.k === 'open') { toast(`Neu im Laden: ${e.n}`, 0, 6000); play('unlock', { gap: 1500 }); } else if (e.k === 'zone') { toast(`Neu aufgetaucht: ${e.n}`, 0, 6000); play('unlock', { gap: 1500 }); } else { toast(w + e.n); play('buy'); } }
  else if (m.k === 'bye') { closed = true; toast(m.t, 1, 1e9); }
};
let closed = false, first = true;
function connect(name) {
  const u = new URL(location.href); let w = u.searchParams.get('w');
  if (!/^[a-z0-9]{6,24}$/.test(w || '')) { w = Array.from(crypto.getRandomValues(new Uint8Array(14)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); u.searchParams.set('w', w); history.replaceState(null, '', u); }
  mem.set('ozean-welt', w);
  let pid = mem.get('ozean-pid'); if (!pid) { pid = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); mem.set('ozean-pid', pid); }
  let wait = 500;
  const open = () => {
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = () => { wait = 500; ws.send(JSON.stringify({ a: 'join', w, pid, name, crew: crewPick })); };
    ws.onmessage = e => handle(JSON.parse(e.data));
    ws.onclose = () => { if (closed) return; toast('Verbindung weg, ich versuche es neu', 1); setTimeout(open, wait = Math.min(8000, wait * 2)); };
    send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  }; open();
}
function startSolo(fresh) {
  let w; try { w = new World(fresh ? null : mine3(), Date.now(), crewPick); } catch { w = new World(null, Date.now(), crewPick); }
  w.players.set('ich', {}); w.solve(); let v = w.version;
  send = m => { const e = w.act('ich', m, 'Du'); if (e) handle({ k: 'no', t: e }); };
  const mine = () => ({ ...w.me('ich'), sk: { ...w.me('ich').sk }, inv: { ...w.me('ich').inv } });
  solo = { w, last: performance.now(), step() { const n = performance.now(), dt = (n - this.last) / 1000; if (dt < .1) return; this.last = n; if (dt < 90) for (let r = dt; r > 0; r -= 1) w.tick(Math.min(1, r)); /* Tab im Hintergrund läuft nur ab und zu. War der Rechner aus, steht die Welt still */ if (w.dirty) w.solve(); if (w.version !== v) { v = w.version; handle({ k: 'l', l: w.layout() }); } if (w.events.length) handle({ k: 'e', e: w.events.splice(0) }); handle({ k: 'g', g: mine() }); handle({ k: 's', s: w.state() }); } };
  handle({ k: 'hi', id: 0, g: mine(), s: w.state(), l: w.layout()});
}
const saveSolo = () => solo && mem.set('ozean-solo-3', JSON.stringify(solo.w.save()));
setInterval(saveSolo, 5000); addEventListener('pagehide', saveSolo);

// ---------- Ton
let mute = mem.get('ozean-stumm') === '1', placedAt = 0;setMute(mute);
function ambience() { // Meer und Pumpen: je näher, desto lauter
  const on = playing && S, sea = !on || S.level <= -DEPTH ? 0 : globe ? .4 : Math.max(.25, 1 - Math.max(0, eye - LEVEL) / 14); let d = 1e9;
  if (on && !globe) for (const b of layout.values()) if (PUMPS[b.t] && b.q > 0) d = Math.min(d, dist(P.c, b.i));
  loop('sea', sea); loop('pump', Math.max(0, 1 - d / 16) ** 2);
}


// ---------- Oberfläche
const SLOTS = ['straw', 'pail', ...Object.keys(BUILD), 'hammer'], NAMES = { straw: 'Strohhalm', pail: 'Eimer', hammer: 'Abbauen' }, NO_TURN = ['pipe', 'main', 'pump', 'dive', 'big', 'giga', 'geo', 'station', 'camel', 'wind', 'storm', 'pole', 'battery', 'electro']; let slot = 0, rot = 0; const cells = [];
const bar = () => SLOTS.map((k, i) => i).filter(i => i === 0 || i === slot || has(SLOTS[i])); // nur was man dabei hat, Tasten 1 bis 0 der Reihe nach
SLOTS.forEach((k, i) => { const d = el('div', 'slot'), im = el('img'); im.alt = ''; d.append(el('i'), im, el('b'), el('span'), el('u')); d.onclick = () => pickSlot(i); $('bar').append(d); cells.push(d); });
const partCost = k => Math.round(BUILD[k].cost * BUILD[k].grow ** (BUILD[k].grow > 1 ? S.n[k] : 0));
function toast(t, bad, ms = 2600) { const same = [...$('toast').children].find(e => e.textContent === t); if (same) return; const d = el('div', bad ? 'bad' : '', t); $('toast').append(d); while ($('toast').children.length > 4) $('toast').firstChild.remove(); setTimeout(() => d.remove(), ms); }
const text = (e, t) => { if (e.textContent !== t) e.textContent = t; }, has = k => k === 'hammer' ? layout.size > 0 : k === 'straw' || (k === 'pail' ? G.pail > 0 : BUILD[k].meter ? open(BUILD[k].at) : G.inv[k] > 0);
const open = at => S.share * 100 >= at, pctText = v => v.toLocaleString('de-DE', { minimumFractionDigits: v < 10 ? 2 : 1, maximumFractionDigits: v < 10 ? 2 : 1 });
for (const [at, n] of ZONES) if (at) { const i = el('i'); i.style.top = at + '%'; i.title = n; $('marks').append(i); }
function hud() {
  if (!S) return; text($('money'), euro(S.money)); text($('income'), `${fmt(S.cash, S.cash < 100 ? 2 : 0)} € pro Sekunde von allein`); const z = GOALS[S.goal]; $('goal').hidden = !z || S.done; if (z) { text($('goaltext'), z.text); text($('goalnum'), z.n > 1 ? `${fmt(Math.min(S.aim, z.n), z.n < 10 ? 1 : 0)} von ${fmt(z.n)} ${z.unit}` : ''); $('goalfill').style.width = Math.min(1, S.aim / z.n) * 100 + '%'; } const P2 = S.gen > 0 || S.need > 0; $('power').hidden = !P2; if (P2) { text($('power'), `Strom: ${fmt(S.gen, 1)} kW da, ${fmt(S.need, 1)} gebraucht`); $('power').classList.toggle('low', S.need > S.draw * 1.03); }
  const pct = S.share * 100; $('seafill').style.height = 100 - pct + '%'; text($('seapct'), pctText(pct) + ' % leer'); text($('level'), `noch ${fmt(S.left)} L`);
  const next = [...Object.values(BUILD), ...Object.values(UP)].filter(b => !open(b.at)).sort((a, b) => a.at - b.at)[0]; text($('next'), next ? `Bei ${next.at} %: ${next.name}` : '');
  text($('crew'), ONLINE ? `${peers.length} da: ${peers.map(p => p[1]).join(', ')}` : '');
  const cap = holds(G), full = Math.min(1, G.m / cap); $('face').style.setProperty('--f', full); $('mouth').classList.toggle('full', full > .995); text($('mouthtext'), full > .995 ? 'Mund voll!' : `${fmt(G.m, 1)} von ${fmt(cap, 1)} L`);
  const shown = bar(); $('bar').classList.toggle('many', shown.length > 9); SLOTS.forEach((k, i) => { const d = cells[i], own = has(k), t = k === 'straw' ? k + G.straw : k === 'pail' ? k + G.pail : k, im = d.children[1]; const n = shown.indexOf(i); d.hidden = n < 0; text(d.children[0], k === 'hammer' ? 'X' : n >= 0 && n < 10 ? '' + (n + 1) % 10 : ''); d.className = 'slot' + (i === slot ? ' on' : '') + (own ? '' : ' none'); const src = own && (pic(t, BUILD[k] ? Au.levelOf(k, S.up) : 0) || im.dataset.s) || ''; if (im.dataset.s !== src) { im.dataset.s = src; if (src) im.src = src; else im.removeAttribute('src'); } im.hidden = !src; text(d.children[2], own ? NAMES[k] || BUILD[k].name : ''); text(d.children[3], own && BUILD[k] ? BUILD[k].meter ? BUILD[k].cost / 2 + ' €/m' : '' + G.inv[k] : ''); d.children[4].style.height = k === 'pail' && own ? G.p / PAILS[G.pail].v * 100 + '%' : 0; });
  const air = breath(G), low = P.air / air; $('air').hidden = !(low < .995); $('airfill').style.width = low * 100 + '%'; $('air').classList.toggle('low', low < .3); text($('airtext'), `Luft ${Math.ceil(P.air || 0)} s`); $('tdive').hidden = !P.swim; $('tjump').classList.toggle('up', !!P.dive);
  text($('tact'), slot === 0 ? 'Trinken' : slot === 1 ? 'Schöpfen' : SLOTS[slot] === 'hammer' ? 'Abbauen' : 'Bauen'); $('tturn').hidden = !turnable(); $('tset').hidden = !(aim.cell >= 0 && layout.get(aim.cell)?.t === 'valve');
  holdTool(SLOTS[slot]); if (!$('shop').hidden) shop();
}
const turnable = () => { const t = SLOTS[slot], b = aim.cell >= 0 && layout.get(aim.cell); return b ? !NO_TURN.includes(b.t) : !!BUILD[t] && has(t) && !NO_TURN.includes(t); };
// ---------- Laden: Reiter, Kacheln mit Bild, Stufen-Punkten und Preis. Was ein Teil kann, steht unten auf dem Schild
const FRESH = ['main', 'salin', 'gush', 'brew', 'geo', 'juice', 'giga', 'works', 'ice', 'brand', 'turbo', 'label']; let viewed = null; // was im Laden schon angesehen wurde, der Rest trägt ein „Neu“
const look1 = k => { if (viewed && !viewed.has(k)) { viewed.add(k); mem.set('ozean-gesehen', [...viewed].join()); } };
const TABS = [['hand', 'Trinken', 'straw2'], ['plant', 'Anlage', 'up.mach'], ['parts', 'Bauteile', 'pump'], ['more', 'Mehr', 'hammer']];
let tab = 'hand', many = 1, picked = {}; const rows = {}, tabs = {}, sums = {};
for (const [k, n, p] of TABS) { const b = el('button'), im = el('img'), c = el('i'); im.alt = ''; b.append(im, el('span', '', n), c); b.onclick = () => { tab = k; $('shelf').scrollTop = 0; shop(); }; $('tabs').append(b); tabs[k] = { b, c, im, p }; }
for (const n of [1, 10, 100]) { const b = el('button', '', n === 100 ? 'Max' : n + '×'); b.onclick = () => { many = n; shop(); }; b.dataset.n = n; $('many').append(b); }
const ROW = k => {
  if (rows[k]) return rows[k]; const d = el('div', 'buy'), p = el('div', 'pic'), im = el('img'), lv = el('em'), n = el('b'), o = el('div', 'dots'), i = el('p'), w = el('strong'), b = el('button'), c = el('span'), h = el('small'); im.alt = ''; p.append(im, lv); b.append(c, h); d.append(p, n, o, i, w, b);
  const show = () => { look1(k); if (picked[tab] !== k) { picked[tab] = k; shop(); } }; d.onclick = show; d.onpointerenter = e => { if (e.pointerType === 'mouse') show(); }; b.onclick = e => { e.stopPropagation(); rows[k].act(); show(); }; $('shelf').append(d); return rows[k] = { n, i, w, b, c, h, d, o, im, lv, max: 0 };
};
// price(j): Preis des j-ten weiteren Kaufs. Zeigt, was der eingestellte Mehrfachkauf kostet. step = [Stufe, höchste Stufe], pic und lv = Bild und seine Stufe
const t2 = (b, k) => b.rate * (PUMPS[k] ? mulOf('pump', S.up.pump) * mulOf('turbo', S.up.turbo) : b.kw ? mulOf('mach', S.up.mach) : mulOf('pipe', S.up.pipe)); // was es mit allen Upgrades schafft
function offer(k, where, o) {
  const r = ROW(k); let cost = o.price(0), n = 1; const end = cost === Infinity; if (!end && !o.one && !o.lock) for (; n < many; n++) { const c = o.price(n); if (c === Infinity || many === 100 && cost + c > S.money) break; cost += c; }
  const ok = !o.lock && !end && S.money >= cost; if (ok && !o.hide && !o.free) sums[where]++; r.d.hidden = !!o.hide || where !== tab; r.act = () => o.buy(o.one ? 1 : n); if (r.d.hidden) return r;
  const src = pic(o.pic, o.lv || 0) || r.im.dataset.s || ''; if (r.im.dataset.s !== src) { r.im.dataset.s = src; if (src) r.im.src = src; } r.im.hidden = !src; text(r.lv, o.own || ''); text(r.n, o.name); text(r.i, o.info); text(r.w, o.lock ? `Kommt, wenn der Ozean zu ${fmt(o.at, 1)} % leer ist` : end ? 'Höchste Stufe erreicht' : o.gain ? o.gain(n) : '');
  const [at, max] = o.step || [0, 0]; if (r.max !== max) { r.max = max; r.o.replaceChildren(...Array.from({ length: max }, () => el('i'))); } for (let i = 0; i < max; i++) r.o.children[i].className = i < at ? 'on' : i < at + n && ok ? 'next' : ''; if (max) r.o.setAttribute('aria-label', `Stufe ${at} von ${max}`);
  text(r.c, o.lock ? `ab ${fmt(o.at, 1)} % leer` : end ? 'Fertig' : euro(cost)); text(r.h, !o.lock && !end && n > 1 ? `${n}×` : ''); if (r.b.disabled === ok) r.b.disabled = !ok; r.b.style.setProperty('--p', o.lock || end ? 0 : Math.min(1, S.money / cost) * 100 + '%'); const neu = !o.lock && o.at > 0 && !viewed.has(k); r.d.classList.toggle('new', neu); r.d.classList.toggle('locked', !!o.lock); r.d.classList.toggle('full', end); r.d.style.order = end ? 2 : o.lock ? 1 : neu ? -1 : 0; return r;
}
function shop() {
  if (!viewed) { const t = mem.get('ozean-gesehen'); viewed = new Set(t ? t.split(',') : S.share < .02 ? [] : [...Object.keys(BUILD).filter(k => open(BUILD[k].at)), ...Object.keys(UP).filter(k => open(UP[k].at)).map(k => 'up' + k)].filter(k => !FRESH.includes(k.replace(/^up/, '')))); }
  text($('shopmoney'), euro(S.money)); text($('shopcash'), `${fmt(S.cash, 1)} € pro Sekunde`); for (const k in tabs) sums[k] = 0; const pct = v => Math.round(v * 100) + ' %', C = S.crew;
  const lock = [...Object.values(BUILD), ...Object.values(UP)].filter(b => !open(b.at)).sort((a, b) => a.at - b.at), soon = { up: lock.filter(u => Object.values(UP).includes(u)).slice(0, 2), part: lock.filter(u => Object.values(BUILD).includes(u)).slice(0, 2) };
  for (const [k, info, say] of [['straw', 'Trinkt schneller', t => `${fmt(t.v, 1)} L/s`], ['mouth', 'Mehr Platz im Mund', t => `${fmt(t.v, 1)} L`], ['pail', 'Trägt Wasser zusätzlich zum Mund', t => `${fmt(t.v)} L`]]) { const t = GEAR[k][G[k] + 1], now = GEAR[k][G[k]]; offer(k, 'hand', { one: 1, pic: k + Math.min(G[k] + 1, GEAR[k].length - 1), step: [G[k], GEAR[k].length - 1], name: (t || now).name, info, gain: () => `${say(now)} → ${say(t)}`, price: () => t ? t.cost * C : Infinity, buy: () => send({ a: 'gear', id: k }) }); }
  const show = { size: g => fmt(holds(g), 1) + ' L', suck: g => fmt(STRAWS[g.straw].v * skill(g, 'suck'), 2) + ' L/s', speed: g => pct(skill(g, 'speed')), air: g => fmt(breath(g), 1) + ' s', carry: g => pct(skill(g, 'carry')) }, tell = { size: 'Mehr Platz im Mund', suck: 'Schneller trinken', speed: 'Schneller laufen und schwimmen', air: 'Länger tauchen', carry: 'Ein voller Eimer bremst weniger' };
  for (const k in SKILL) { const l = G.sk[k] | 0; offer('sk' + k, 'hand', { pic: 'sk.' + k, lv: Math.min(10, l + 1), step: [l, SKILL[k].max], name: SKILL[k].name, info: tell[k], gain: n => `${show[k](G)} → ${show[k]({ ...G, sk: { ...G.sk, [k]: l + n } })}`, price: j => stepCost(SKILL[k], l + j) * C, buy: n => send({ a: 'skill', id: k, n }), hide: k === 'carry' && !G.pail }); }
  for (const k of ['price', 'camel', 'hump', 'power', 'pump', 'hose', 'pipe', 'mach', 'salt', 'eff', 'brand', 'turbo', 'label']) { const u = UP[k], l = S.up[k], at = n => k === 'hose' ? HOSE + HOSE_UP * n + ' m' : pct(mulOf(k, n)), no = !open(u.at); offer('up' + k, 'plant', { pic: 'up.' + k, lv: Math.min(10, l + 1), step: [l, u.max], name: u.name, info: u.info, gain: n => `${at(l)} → ${at(l + n)}`, price: j => stepCost(u, l + j), buy: n => send({ a: 'up', id: k, n }), lock: no, at: u.at, hide: no && !soon.up.includes(u) }); }
  for (const k in BUILD) if (BUILD[k].meter) { const b = BUILD[k], no = !open(b.at), q = offer(k, 'parts', { one: 1, pic: k, lv: Au.levelOf(k, S.up), name: b.name, info: b.info, gain: () => `${b.cost / 2} € pro Meter`, price: () => 0, buy: () => { openShop(false); pickSlot(SLOTS.indexOf(k)); }, lock: no, at: b.at, hide: no && !soon.part.includes(b), free: 1 }); if (!no) text(q.c, 'Ziehen'); } else { const b = BUILD[k], no = !open(b.at), own = G.inv[k] | 0, r = offer(k, 'parts', { pic: k, lv: Au.levelOf(k, S.up), name: `${b.pack > 1 ? b.pack + ' × ' : ''}${b.name}`, own: own ? own + '×' : '', info: b.info + (b.from || b.times ? `. Stärker mit „${UP.mach.name}“` : ''), gain: b.rate && t2(b, k) ? () => `${fmt(t2(b, k), 1)} L/s` : null, price: j => Math.round(b.cost * b.grow ** (b.grow > 1 ? S.n[k] + j * b.pack : 0)) * b.pack, buy: n => send({ a: 'part', t: k, n }), lock: no, at: b.at, hide: no && !soon.part.includes(b) }); r.own = own; }
  for (const k in tabs) { tabs[k].b.classList.toggle('on', k === tab); text(tabs[k].c, sums[k] ? sums[k] + '' : ''); tabs[k].c.hidden = !sums[k]; } for (const b of $('many').children) b.classList.toggle('on', +b.dataset.n === many); for (const k in tabs) { const t = tabs[k], src = pic(t.p, k === 'plant' ? 5 : 0); if (src && t.im.dataset.s !== src) { t.im.dataset.s = src; t.im.src = src; } }
  let p = rows[picked[tab]]; if (!p || p.d.hidden) { const l = Object.keys(rows).filter(k => !rows[k].d.hidden).sort((a, b) => rows[a].d.style.order - rows[b].d.style.order); p = rows[picked[tab] = l[0]]; } for (const k in rows) rows[k].d.classList.toggle('sel', rows[k] === p); if (p) { text($('dname'), p.n.textContent); text($('dinfo'), p.i.textContent); text($('dgain'), p.w.textContent); $('dback').hidden = !(tab === 'parts' && p.own); }
  $('detail').hidden = $('many').hidden = $('shelf').hidden = tab === 'more'; $('options').hidden = tab !== 'more';
}
function openShop(on) { $('shop').hidden = !on; if (on) { shop(); document.exitPointerLock?.(); } else lock(); }
$('close').onclick = () => openShop(false); $('dback').onclick = () => send({ a: 'sell', t: picked.parts }); $('back').onclick = () => { home(); openShop(false); }; const sound = () => { mute = !mute; setMute(mute); mem.set('ozean-stumm', mute ? '1' : '0'); text($('sound'), mute ? 'Ton an' : 'Ton aus'); }; text($('sound'), mute ? 'Ton an' : 'Ton aus'); $('sound').onclick = sound;
const looks = () => { text($('bild'), LOOK.rich ? 'Grafik: schön' : 'Grafik: schnell'); text($('kamera'), LOOK.move ? 'Kamera: bewegt' : 'Kamera: ruhig'); text($('blur'), LOOK.blur ? 'Bewegungsunschärfe: an' : 'Bewegungsunschärfe: aus'); $('blur').hidden = !LOOK.rich; $('blur').style.display = LOOK.rich ? '' : 'none'; }, flip = (b, k, name) => { $(b).onclick = () => { LOOK[k] = !LOOK[k]; LOOK.step = 2; if (!LOOK.rich) free(); mem.set(name, LOOK[k] ? '1' : '0'); looks(); }; }; flip('bild', 'rich', 'ozean-bild'); flip('kamera', 'move', 'ozean-kamera'); flip('blur', 'blur', 'ozean-blur'); looks();
$('invite').hidden = !ONLINE; $('invite').onclick = async () => { try { await navigator.clipboard.writeText(location.href); text($('invite'), 'Kopiert. Schick ihn deinen Freunden'); } catch { text($('invite'), location.href); } };
$('reset').onclick = () => { saveSolo(); location.href = location.pathname + '?neu'; };
function finish() { $('endtext').textContent = `${fmt(total(S.crew))} Liter, ausgetrunken in ${fmt(S.time / 3600, 1)} Stunden. Auf der anderen Seite der Erde liegt ein Stöpsel. Das hätte auch schneller gehen können.`; $('end').hidden = false; document.exitPointerLock?.(); }
$('endok').onclick = () => { $('end').hidden = true; lock(); };

// ---------- Eingabe
const key = {}; let down = false, locked = false, freeLook = false, dragR = false, lastCell = null, globe = false; const GV = V();
function lock() { if (touch) { $('resume').hidden = true; return; } if (freeLook) { $('resume').hidden = true; return; } try { const p = $('view').requestPointerLock(); p?.catch?.(() => setTimeout(() => { if (!locked) fallback(); }, 200)); } catch { fallback(); } }
function fallback() { if (freeLook) return; freeLook = true; $('resume').hidden = true; toast('Umsehen: rechte Maustaste ziehen oder Pfeiltasten', 0, 7000); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); down = false; $('resume').hidden = locked || touch || freeLook || !playing || !$('shop').hidden || !$('end').hidden; });
document.addEventListener('pointerlockerror', fallback);
$('resume').onclick = lock;
const split = () => { const b = aim.cell >= 0 && layout.get(aim.cell); if (b?.t === 'valve') send({ a: 'split', i: aim.cell }); };
const spin = () => { const b = aim.cell >= 0 && layout.get(aim.cell); if (b && !NO_TURN.includes(b.t)) send({ a: 'turn', i: aim.cell }); else rot = (rot + 1) % 4; };
const turn = a => P.f.applyAxisAngle(P.n, a);
addEventListener('mousemove', e => { if (!playing || !(locked || (freeLook && dragR))) return; const mx = Math.max(-150, Math.min(150, e.movementX)), my = Math.max(-150, Math.min(150, e.movementY)); if (globe) { const r = V(1, 0, 0).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); GV.applyAxisAngle(u, -mx * .004).applyAxisAngle(r, -my * .004); return; } turn(-mx * .0023); P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - my * .0023)); });
$('view').addEventListener('mousedown', e => { if (!playing || touch) return; if (e.button === 2) { dragR = true; return; } if (e.button) return; if (!locked && !freeLook) { lock(); return; } down = true; ray = null; lastCell = null; });
addEventListener('mouseup', e => { if (e.button === 2) dragR = false; else { down = false; lastCell = null; } }); addEventListener('contextmenu', e => playing && e.preventDefault());
addEventListener('wheel', e => { if (!playing || !$('shop').hidden) return; for (let k = 1; k <= SLOTS.length; k++) { const s = (slot + Math.sign(e.deltaY) * k + 2 * SLOTS.length) % SLOTS.length; if (has(SLOTS[s])) { pickSlot(s); break; } } }, { passive: true });
function pickSlot(i) { slot = i; down = false; hud(); }
let shore = START; function findShore() { let b = 1e9; for (let i = 0; i < CELLS; i++) if (H[i] < -.1) { const d = dist(i, OFFICE) + dist(i, START) * .5; if (d < b) { b = d; shore = i; } } }
const home = () => { // neben der Ausleerstation, Blick auf Station und Wasser zugleich
  const w = up(shore), e = up(OFFICE).sub(w).normalize(), r = V().crossVectors(w, e).normalize(); P.n.copy(w).addScaledVector(e, 9 / RAD).addScaledVector(r, 9.5 / RAD).normalize(); P.f.copy(r).negate().addScaledVector(e, -.12); P.f.addScaledVector(P.n, -P.f.dot(P.n)).normalize(); P.pitch = -.14; P.s.set(1, 0, 0); P.alt = LAND; P.vy = 0; P.c = cellAt(P.n.x, P.n.y, P.n.z); };
const setGlobe = on => { globe = on; if (on) GV.copy(P.n); down = false; $('hud').classList.toggle('far', on); text($('tglobe'), on ? 'Zurück' : 'Kugel'); };
addEventListener('keydown', e => {
  if (!playing || e.target.tagName === 'INPUT') return; if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; key[e.code] = true;
  if (/^Digit\d$/.test(e.code)) { const i = bar().filter(i => SLOTS[i] !== 'hammer')[(+e.code[5] + 9) % 10]; if (i != null) pickSlot(i); } if (e.code === 'KeyX' && layout.size) pickSlot(SLOTS.length - 1); if (e.code === 'KeyF') split();
  if (e.code === 'KeyE') { setGlobe(false); openShop($('shop').hidden); } if (e.code === 'KeyH') home(); if (e.code === 'KeyG' || e.code === 'Tab') setGlobe(!globe);
  if (e.code === 'KeyM') { sound(); toast(mute ? 'Ton aus' : 'Ton an'); }
  if (e.code === 'KeyR') spin();
});
addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; down = false; });
// ---------- Handy: links Steuerknüppel, rechts wischen zum Umsehen, antippen oder halten zum Benutzen, dazu Knöpfe
let ray = null, tap = 0, seen = false; const press = r => { ray = r; down = true; lastCell = null; seen = false; tap = 0; }, release = () => { if (!seen) { tap = 1; return; } down = false; lastCell = null; ray = null; }; // auch ein sehr kurzer Tipp zählt einen Bildaufbau lang
const stick = { id: null, x: 0, y: 0, f: 0, s: 0 }, eyeF = { id: null }; // ray: Stelle am Bildschirm, auf die gezielt wird, sonst Fadenkreuz
const setTouch = on => { if (touch === on && $('how').textContent) return; touch = on; document.body.classList.toggle('touch', on); if (on) { document.exitPointerLock?.(); $('resume').hidden = true; } text($('how'), on ? 'Links laufen mit dem Steuerknüppel, rechts wischen zum Umsehen. Zum Trinken und Bauen die Stelle gedrückt halten oder den großen Knopf nehmen. Ist der Mund voll, ab zur Ausleerstation.' : 'Laufen mit WASD, umsehen mit der Maus, trinken mit gedrückter Maustaste. Ist der Mund voll, ab zur Ausleerstation.'); };
addEventListener('pointerdown', e => setTouch(e.pointerType === 'touch'), true);
const swipe = (dx, dy) => { const k = .0062; if (globe) { const r = V(1, 0, 0).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); GV.applyAxisAngle(u, -dx * k).applyAxisAngle(r, -dy * k); return; } turn(-dx * k); P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - dy * k)); };
const ndc = e => ({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 });
function knob(x, y, on) { $('stick').classList.toggle('on', on); if (on) { $('stick').style.left = stick.x + 'px'; $('stick').style.top = stick.y + 'px'; } else $('stick').removeAttribute('style'); $('knob').style.transform = `translate(${x}px,${y}px)`; }
const pad = $('view');
pad.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || !playing) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
  if (!globe && stick.id === null && e.clientX < innerWidth * .4 && e.clientY > innerHeight * .4) { Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, f: 0, s: 0 }); knob(0, 0, true); return; }
  if (eyeF.id === null) { Object.assign(eyeF, { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mode: '', at: ndc(e) }); eyeF.timer = setTimeout(() => { if (eyeF.id !== null && !eyeF.mode && !globe) { eyeF.mode = 'use'; press(eyeF.at); } }, 220); }
});
pad.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy), m = 52; if (l > m) { dx *= m / l; dy *= m / l; } stick.s = dx / m; stick.f = -dy / m; stick.run = l > m * 1.5; knob(dx, dy, true); return; }
  if (e.pointerId !== eyeF.id) return; const dx = e.clientX - eyeF.x, dy = e.clientY - eyeF.y; eyeF.x = e.clientX; eyeF.y = e.clientY;
  if (eyeF.mode === 'use') { ray = ndc(e); return; } // halten und ziehen: Rohre mit dem Finger verlegen
  if (!eyeF.mode && Math.hypot(e.clientX - eyeF.x0, e.clientY - eyeF.y0) > 9) { eyeF.mode = 'look'; swipe(e.clientX - eyeF.x0, e.clientY - eyeF.y0); } else if (eyeF.mode === 'look') swipe(dx, dy);
});
const lift = e => {
  if (e.pointerId === stick.id) { stick.id = null; stick.f = stick.s = 0; stick.run = false; knob(0, 0, false); }
  if (e.pointerId === eyeF.id) { clearTimeout(eyeF.timer); if (eyeF.mode === 'use') release(); else if (!eyeF.mode && !globe && e.type === 'pointerup') { press(eyeF.at); tap = 1; } eyeF.id = null; }
};
pad.addEventListener('pointerup', lift); pad.addEventListener('pointercancel', lift);
{ // der große Knopf: halten zum Benutzen, dabei ziehen zum Umsehen
  const b = $('tact'); let x = 0, y = 0; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; press(null); });
  b.addEventListener('pointermove', e => { if (!b.hasPointerCapture(e.pointerId)) return; swipe(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, release);
  for (const [id, k] of [['tjump', 'Space'], ['tdive', 'KeyC']]) { const j = $(id); j.addEventListener('pointerdown', e => { e.preventDefault(); key[k] = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) j.addEventListener(t, () => { key[k] = false; }); }
  $('tshop').onclick = () => { setGlobe(false); openShop($('shop').hidden); }; $('tglobe').onclick = () => setGlobe(!globe); $('tturn').onclick = () => spin(); $('tset').onclick = () => split();
}
setTouch(touch); for (const t of ['gesturestart', 'dblclick']) addEventListener(t, e => e.preventDefault());

// ---------- Startbild: Spielerzahl wählen oder weiterspielen
const url = new URL(location.href); let known = null, fresh = url.searchParams.has('neu'), rebuild = 0;
const crewText = () => { text($('crewn'), '' + crewPick); text($('crewinfo'), `${crewPick === 1 ? 'Für dich allein' : `Für ${crewPick} Leute`}: ${fmt(total(crewPick))} Liter, rund 10 Stunden. Später mitspielen geht trotzdem, nur der Ozean wächst dann nicht mehr.`); };
function startScreen() {
  $('pick').hidden = !!known; $('known').hidden = !known; crewText(); if (known) text($('known'), `${ONLINE ? 'Diese Welt' : 'Dein Ozean'} für ${known.crew === 1 ? 'eine Person' : known.crew + ' Leute'} ist zu ${pctText(known.share * 100)} % leer.`);
  text($('play'), known ? 'Weitertrinken' : 'Austrinken'); $('new').hidden = !known; $('old').hidden = !ONLINE || url.searchParams.has('w') || !mem.get('ozean-welt');
}
const setCrew = n => { crewPick = Math.max(1, Math.min(MAX_CREW, n)); crewText(); clearTimeout(rebuild); rebuild = setTimeout(() => { if (!playing && buildPlanet(crewPick)) home(); }, 250); };
$('less').onclick = () => setCrew(crewPick - 1); $('more').onclick = () => setCrew(crewPick + 1);
$('new').onclick = () => { if (ONLINE) { location.href = location.pathname; return; } known = null; fresh = true; startScreen(); };
$('old').onclick = () => { location.href = location.pathname + '?w=' + mem.get('ozean-welt'); };
if (!ONLINE) { const s = !fresh && mine3(); if (s) { const w = new World({ ...s, last: Date.now() }); known = { crew: w.crew, share: w.share, size: w.size }; } startScreen(); }
else { startScreen(); const w = url.searchParams.get('w'); if (w) fetch('welt?w=' + encodeURIComponent(w)).then(r => r.json()).then(k => { if (!k || playing) return; known = k; crewPick = k.crew; startScreen(); if (buildPlanet(k.crew, k.size)) home(); }).catch(() => {}); }
$('go').onsubmit = e => { e.preventDefault(); clearTimeout(rebuild); const name = $('name').value.trim() || 'Gast'; mem.set('ozean-name', name); mem.set('ozean-leute', crewPick); startSound(); $('name').blur(); $('start').hidden = true; $('hud').hidden = false; playing = true; if (touch) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); if (ONLINE) connect(name); else { startSolo(fresh); if (fresh) history.replaceState(null, '', location.pathname); } lock(); };
$('name').value = mem.get('ozean-name') || ''; $('mode').textContent = ONLINE ? 'Wer diesen Link öffnet, landet in derselben Welt.' : location.hostname.endsWith('.github.io') ? 'Testseite. Hier spielst du allein, dein Stand bleibt in diesem Browser.' : 'Solo-Version. Dein Stand wird in diesem Browser gespeichert.'; if (ONLINE && !url.searchParams.has('w')) $('mode').textContent = 'Nach dem Start kopierst du im Laden den Link für deine Freunde.';
if (ONLINE && once.get('ozean-weiter') && url.searchParams.has('w')) { once.set('ozean-weiter', ''); setTimeout(() => { $('go').requestSubmit(); toast('Update geladen', 0, 6000); }, 300); }
window.claude?.hot?.snapshot?.(() => { saveSolo(); return {}; });

// ---------- Zielen und Bauen
const aim = { cell: -1, water: -1, at: V() }, dir = V();
const ghost = group(box(1.96, .08, 1.96, new T.MeshBasicMaterial({ transparent: true, opacity: .6 }), 0, .06), arrow(M.coral, .5)); ghost.children[0].castShadow = false; ghost.visible = false; scene.add(ghost); const halo = new T.Mesh(new T.TorusGeometry(1, .012, 4, 64), new T.MeshBasicMaterial({ color: '#ffd84d' })); halo.rotation.x = Math.PI / 2; ghost.add(halo);
function look() {
  if (ray) dir.set(ray.x, ray.y, .5).unproject(cam).sub(cam.position).normalize(); else cam.getWorldDirection(dir); aim.cell = aim.water = -1; const v = V();
  for (let t = .3; t < 15; t += .07) {
    v.copy(cam.position).addScaledVector(dir, t); const r = v.length() - RAD, c = cellAt(v.x, v.y, v.z), b = layout.get(c), h = ground(v.x, v.y, v.z) + (isOffice(c) ? 4 : b ? b.t === 'pipe' || b.t === 'belt' ? .6 : b.t === 'camel' ? 1 : 2 : 0);
    if (aim.water < 0 && r < LEVEL && wet(c)) { aim.water = c; aim.at.copy(v); if (slot < 2) return; }
    if (r < h) { if (!isOffice(c)) aim.cell = c; return; }
  }
}
function facing(i) { let best = 0, bd = -2; const s = V(); for (let k = 0; k < 4; k++) { const d = side(i, k, s).dot(P.f); if (d > bd) { bd = d; best = k; } } return (best + rot) % 4; }
let use = 0, target = -1;
// ---------- Rohr und Band ziehen: gedrückt halten, Weg zeigen, beim Loslassen bauen
let route = [], routeT = ''; const trail = inst(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: .65 }), 200); trail.castShadow = trail.receiveShadow = false; trail.count = 0;
const fits = (t, i) => !isOffice(i) && !wet(i) && (!layout.has(i) || layout.get(i).t === (t === 'main' ? 'pipe' : t));
function pull(t, i) {
  if (!route.length || routeT !== t) { if (!fits(t, i)) { if (wet(i)) toast('Noch unter Wasser', 1, 900); return; } route = [i]; routeT = t; return; }
  const k = route.indexOf(i); if (k >= 0) { route.length = k + 1; return; } // zurückziehen kürzt
  const from = route.at(-1), prev = new Map([[from, -1]]), q = [from]; for (let n = 0; n < q.length && n < 1500 && !prev.has(i); n++) for (let s = 0; s < 4; s++) { const j = NB[q[n] * 4 + s]; if (!prev.has(j) && !route.includes(j) && fits(t, j)) { prev.set(j, q[n]); q.push(j); } }
  if (!prev.has(i)) return; const way = []; for (let j = i; j !== from; j = prev.get(j)) way.unshift(j); route.push(...way); if (route.length > 200) route.length = 200;
}
const routeCost = () => route.filter(i => !layout.has(i) || routeT === 'main' && layout.get(i).f !== 2).length;
function showRoute() {
  const on = route.length > 0, p = $('pull'); if (on && (!down || !$('shop').hidden || SLOTS[slot] !== routeT)) { if (!down && $('shop').hidden && SLOTS[slot] === routeT) { placedAt = performance.now(); send({ a: 'line', t: routeT, p: route, d: facing(route[0]) }); } route = []; }
  if (!route.length) { if (trail.count) { trail.count = 0; } p.hidden = true; return; }
  const n = routeCost(), cost = n * BUILD[routeT].cost, ok = cost <= S.money; trail.count = 0; for (const i of route) setM(trail, basis(i, 0), 0, .25, 0, 0, 1.5, .35, 1.5, ok ? '#7fd4ff' : '#ff3b2e'); flushI(trail); p.hidden = false; text(p, `${n * 2} m, ${euro(cost)}${ok ? '' : ', zu teuer'}`);
}
function interact() {
  const t = SLOTS[slot], i = aim.cell, b = i >= 0 ? layout.get(i) : null; use = 0; target = -1;
  ghost.visible = !!(i >= 0 && BUILD[t] && has(t) && !b && route.length < 2);
  if (ghost.visible) { place(ghost, i, facing(i), surf(i)); ghost.scale.setScalar(SIZE[i]); ghost.children[0].material.color.set(wet(i) ? '#ff3b2e' : '#7fd4ff'); ghost.children[1].visible = !NO_TURN.includes(t); const hr = t === 'pole' ? GRID_R.pole : SOURCE(t) ? GRID_R.near : 0; halo.visible = hr > 0; if (hr) { halo.scale.setScalar(hr / SIZE[i]); halo.position.y = .5; } }
  if (down && $('shop').hidden) {
    if (slot < 2) {
      if (aim.water < 0 || dist(P.c, aim.water) > 8.5) for (let m = 1; m < 8; m += .5) { const v = P.n.clone().addScaledVector(P.f, m / RAD).normalize(), c = cellAt(v.x, v.y, v.z); if (wet(c)) { aim.water = c; aim.at.copy(v).multiplyScalar(RAD + surf(c)); break; } } // Blick geht zu weit: nächstes Wasser davor
      const full = slot ? G.p >= PAILS[G.pail].v - .01 : G.m >= holds(G) - .01;
      if (slot && !G.pail) toast('Du hast noch keinen Eimer', 1, 900); else if (aim.water < 0) toast('Schau aufs Wasser', 1, 900); else if (dist(P.c, aim.water) > 8.5) toast('Geh näher ans Wasser', 1, 900); else if (full) toast(slot ? 'Eimer voll! Ab zur Ausleerstation' : 'Mund voll! Ab zur Ausleerstation', 1, 1500); else { use = slot + 1; target = aim.water; }
    } else if (i >= 0 && lastCell !== i) {
      const drag = lastCell != null, prev = lastCell;
      if (t === 'hammer') { if (b) send({ a: 'remove', i }); else if (!drag) toast('Hier steht nichts', 1, 900); lastCell = i; }
      else if (BUILD[t]?.meter) { pull(t, i); lastCell = i; }
      else if (!drag) { if (!b) { placedAt = performance.now(); send({ a: 'build', t, i, d: facing(i) }); } lastCell = i; }
    }
  }
  showRoute(); const inf = $('info');
  if (b) { const k = [b.i, b.t, b.s, b.q, b.v, b.f].join(); inf.hidden = false; if (inf.dataset.k !== k) { inf.dataset.k = k; const bad = !CALM.includes(b.s) || b.s === 'weak' || b.s === 'slow'; inf.replaceChildren(el('b', '', BUILD[b.t === 'pipe' && b.f === 2 ? 'main' : b.t].name)); const say = (t, c = '') => inf.append(el('div', c, t)), B = BUILD[b.t];
    if (b.t === 'station') say('Hier kannst du Mund und Eimer leeren'); else if (b.t === 'pole') say('Versorgt alles im Umkreis von 9 m'); else {
      if (B.gen) say(`${fmt(b.q, 1)} von ${fmt(b.cap, 1)} Kilowatt`); else if (B.store) say(`${Math.round(b.f * 100)} % geladen${Math.abs(b.q) > .05 ? `, ${fmt(Math.abs(b.q), 1)} kW` : ''}`); else say(`${fmt(b.q, 1)} von ${fmt(b.cap, 1)} Liter pro Sekunde`);
      if (b.t === 'tower') say(`${fmt(b.f * B.hold)} von ${fmt(B.hold)} Liter drin`); if (b.t === 'valve') say(`Geradeaus / rechts / links: ${SPLITS[b.f][0]}. ${touch ? 'Mit Einstellen ändern' : 'Mit F ändern'}`); if (b.q > .001 && b.v > 0 && !SOURCE(b.t)) say(`Wert: ${b.v.toFixed(2).replace('.', ',')} € pro Liter`); if (B.salt && b.q > .001 && b.s !== 'dirty') say(`Dazu Salz für ${fmt(b.q * B.salt * mulOf('salt', S.up.salt) * priceOf(S.up), 2)} € pro Sekunde`); if ((B.from || B.times) && b.q > .001 && b.s !== 'dirty' && b.s !== 'loop') say(`Bringt ${fmt(b.q * (B.from ? b.v - B.from : b.v - b.v / B.times) * priceOf(S.up), 2)} € pro Sekunde mehr`, 'plus'); if (B.from && b.s === 'ok' && b.q < b.cap * .6) say(`Nur zu ${Math.round(b.q / b.cap * 100)} % ausgelastet, hier passt mehr Wasser durch`); if (B.kw) say(b.f < 0 ? 'Läuft ohne Strom weiter, stand schon in Version 3' : `Braucht bis zu ${fmt(B.kw * mulOf('eff', S.up.eff), 1)} kW Strom`);
      say(STATE[b.s], bad ? 'bad' : ''); if (b.s === 'full' && (B.from || B.times)) say(S.up.mach < UP.mach.max ? `Schafft mehr mit „${UP.mach.name}“ im Laden (Stufe ${S.up.mach} von ${UP.mach.max})` : 'Stell eine zweite daneben oder nimm die große Ausgabe'); } } } else inf.hidden = true; if (!$('shop').hidden) inf.hidden = true;
}
function compass() { // Weg zur nächsten Ausleerstation
  let best = OFFICE, bd = dist(P.c, OFFICE); for (const b of layout.values()) if (b.t === 'station') { const d = dist(P.c, b.i); if (d < bd) { bd = d; best = b.i; } }
  const v = up(best), r = V().crossVectors(P.f, P.n); $('arrow').style.transform = `rotate(${Math.atan2(v.dot(r), v.dot(P.f))}rad)`; text($('way'), `Ausleerstation ${Math.round(bd)} m`);
}

// ---------- Laufen, Schwimmen, Springen
const solid = c => { if (isOffice(c)) return 99; const b = layout.get(c); return HG[c] + (b && b.t !== 'pipe' && b.t !== 'belt' && b.t !== 'camel' && c !== P.c ? 2 : 0); };
function move(dt) {
  const f = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0) + stick.f, s = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0) + stick.s, l = Math.max(1, Math.hypot(f, s)), fast = skill(G, 'speed') / (1 + .25 * (G.pail ? G.p / PAILS[G.pail].v : 0) * skill(G, 'carry'));
  turn(((key.ArrowLeft ? 1 : 0) - (key.ArrowRight ? 1 : 0)) * dt * 2); P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch + ((key.ArrowUp ? 1 : 0) - (key.ArrowDown ? 1 : 0)) * dt * 1.5));
  const sink = P.swim && (key.KeyC || key.ShiftLeft), sp = (P.swim ? 5.5 * (P.dive ? Math.max(.25, Math.cos(P.pitch)) : 1) : key.ShiftLeft || stick.run ? 12 : 7.5) * fast * dt / l / (RAD + P.alt), right = V().crossVectors(P.f, P.n), step = P.swim ? 2.3 : 1.15, rr = .35 / RAD;
  const free = n => [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => { const v = n.clone().addScaledVector(P.f, a * rr).addScaledVector(right, b * rr); return solid(cellAt(v.x, v.y, v.z)) <= P.alt + step; });
  if (f || s) { const stuck = !free(P.n); for (const [a, b] of [[f, s], [f, 0], [0, s]]) { if (!a && !b) continue; const n = P.n.clone().addScaledVector(P.f, a * sp).addScaledVector(right, b * sp).normalize(); if (stuck || free(n)) { P.n.copy(n); break; } } }
  for (const v of [P.f, P.s]) v.addScaledVector(P.n, -v.dot(P.n)).normalize(); P.c = cellAt(P.n.x, P.n.y, P.n.z);
  const g = ground(P.n.x, P.n.y, P.n.z), top = LEVEL - 1.15; P.swim = g < top && P.alt <= top + .1;
  if (P.swim && (sink || P.dive)) { // Tauchen: man schwimmt dahin, wohin man schaut. Ohne Luft treibt man nach oben
    const was = P.dive, want = P.out ? 3.2 : (key.Space ? 3.2 : 0) - (sink ? 3.2 : 0) + (was ? f / l * 5.5 * fast * Math.sin(P.pitch) : 0); P.vy += (want - P.vy) * Math.min(1, dt * 5); P.alt = Math.max(g, P.alt + P.vy * dt); P.ground = false; P.dive = P.alt < top - (sink || want < 0 ? .02 : .5); if (!P.dive) { P.alt = Math.min(P.alt, top); P.vy = 0; }
  } else if (P.swim) { P.vy = 0; P.alt += (top - P.alt) * Math.min(1, dt * 6); if (key.Space && !P.up) { P.vy = 3.5; P.alt += .11; } }
  else { if (key.Space && P.ground) { P.vy = 7; P.ground = false; } P.vy -= 20 * dt; P.alt += P.vy * dt; if (P.alt <= g || (P.ground && P.vy <= 0 && P.alt - g < .35)) { P.alt = P.ground || g - P.alt < .4 ? g : Math.min(g, P.alt + dt * 14); P.vy = 0; P.ground = true; } else if (P.alt > g + .05) P.ground = false; }
  if (!P.swim) P.dive = false; if (!key.Space) P.up = false; else if (P.dive) P.up = true; // beim Auftauchen nicht gleich aus dem Wasser springen
  const cap = breath(G), under = P.alt + 1.62 < LEVEL; P.air = Math.max(0, Math.min(cap, (P.air ?? cap) + (under ? -dt : dt * cap / 1.5))); if (under && !P.air && !P.out) { P.out = true; toast('Luft alle! Du treibst nach oben', 1); } if (!under) P.out = false;
}
const view = new T.Matrix4(), tilt = new T.Quaternion(), aspect = () => innerWidth / innerHeight;
function camera(dt) { aimCam(dt); const far = !playing || globe; daylight(far); dive(far); }
function aimCam(dt) {
  const far = !playing || globe; stars.visible = far; scene.fog = far ? null : fog; scene.background.copy(far ? SPACE : SKY); dome.visible = !far; sky.visible = far; U.uFar.value = far ? 1 : 0; hand.visible = !far; if (cam.near !== (far ? 5 : .05)) { cam.near = far ? 5 : .05; cam.updateProjectionMatrix(); } { const c = Math.cos(Math.min(1.5, 75 / RAD + .2)); for (const m of chunks) m.visible = far || m.userData.n.dot(P.n) > c; for (const m of seas) m.visible = LEVEL > -DEPTH + .01 && (far || m.userData.n.dot(P.n) > Math.cos(1.05)); }
  if (far) { if (!playing) { const a = T0 * .07 + .5; GV.set(Math.cos(a) * .75, .72, Math.sin(a) * .75).normalize(); } const d = RAD * (aspect() < 1 ? 5 : 3); cam.position.copy(GV).multiplyScalar(d); const u = playing ? V(0, 1, 0).applyQuaternion(cam.quaternion) : V(0, 1, 0); cam.up.copy(u); cam.lookAt(0, 0, 0); cam.setViewOffset(innerWidth, innerHeight, playing || aspect() < 1 ? 0 : -innerWidth * .2, 0, innerWidth, innerHeight); hemi.position.copy(GV); sun.position.copy(cam.position).addScaledVector(V(1, 0, 0).applyQuaternion(cam.quaternion), -130).addScaledVector(u, 110); sun.target.position.set(0, 0, 0); U.uSun.value.copy(sun.position).normalize(); return; }
  if (cam.view?.enabled) cam.clearViewOffset(); eye += (P.alt - eye) * Math.min(1, dt * 14); cam.position.copy(P.n).multiplyScalar(RAD + eye + 1.62); bz.copy(P.f).negate(); bx.crossVectors(P.n, bz); view.makeBasis(bx, P.n, bz); cam.quaternion.setFromRotationMatrix(view).multiply(tilt.setFromAxisAngle(V(1, 0, 0), P.pitch)); liven(dt); if (scene.environment) scene.environmentRotation.setFromQuaternion(tilt.setFromUnitVectors(P.n, Y));
  hemi.position.copy(P.n); sun.target.position.copy(P.n).multiplyScalar(RAD + P.alt); sun.position.copy(sun.target.position).addScaledVector(P.n, 62).addScaledVector(P.s, 38).addScaledVector(V().crossVectors(P.n, P.s), 22); U.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); dome.position.copy(cam.position); dome.material.uniforms.uUp.value.copy(P.n);
}
let eye = P.alt, last = performance.now(), tHud = 0, tPos = 0, T0 = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; T0 += dt;
  solo?.step(); const on = playing && S; if (on && !globe && $('shop').hidden && $('end').hidden) move(dt); camera(dt); cam.updateMatrixWorld();
  if (on && !globe) { look(); interact(); } else { use = 0; ghost.visible = false; $('info').hidden = true; route = []; trail.count = 0; $('pull').hidden = true; }
  const k = use === 2; hand.position.y = use === 1 ? Math.sin(T0 * 22) * .012 : k ? -.12 + Math.sin(T0 * 7) * .1 : Math.sin(T0 * 2) * .006; hand.rotation.x = use === 1 ? -.12 : k ? Math.sin(T0 * 7) * .15 : 0;
  if (down && on) seen = true; if (tap && seen) { tap = 0; down = false; lastCell = null; ray = null; }
  drops.count = 0; const spit = now - emptying < 250 && on && !globe; if (use || spit) { const n = P.n, sz = .5 + Math.min(4, (use ? G.straw : G.mouth) * .35), a = use ? aim.at : cam.position.clone().addScaledVector(dir, 3).addScaledVector(n, -1.4), m = cam.position.clone().addScaledVector(dir, .5).addScaledVector(n, -.35), o = V(); for (let i = 0; i < 22; i++) { const q = (T0 * 1.6 + i / 22) % 1; o.lerpVectors(a, m, use ? q : 1 - q).addScaledVector(n, spit ? Math.sin(q * 3.1) * .5 : 0).addScaledVector(P.f, Math.sin(i * 9) * .1); setM(drops, null, o.x, o.y, o.z, 0, sz, sz, sz, '#ffffff'); } flushI(drops); }
  loop('slurp', use ? 1 : 0);
  LEVEL += ((S ? S.level : 0) - LEVEL) * Math.min(1, dt * 3); seaU.t.value = T0; seaU.r.value = RAD + LEVEL; $('under').style.opacity = isWet() && !post() ? .08 : 0;
  for (const f of float) { const swim = HG[f.c] < LEVEL - .2, h = swim ? LEVEL : HG[f.c] + .3; f.h += (h - f.h) * Math.min(1, dt * 3); up(f.c, f.g.position).multiplyScalar(RAD + f.h + (swim ? Math.sin(T0 * 1.3 + f.p) * .05 : 0)); f.g.quaternion.copy(f.q); if (swim) { f.g.rotateX(Math.sin(T0 * 1.1 + f.p) * .09); f.g.rotateZ(Math.cos(T0 * .9 + f.p) * .09); } }
  sky.rotation.y = T0 * .006; for (const g of gulls) { const a = T0 * (.16 + g.i * .03) + g.i * 2, th = (20 + g.i * 6) / RAD; g.g.position.setFromSphericalCoords(RAD + 9 + g.i * 2 + Math.sin(T0 + g.i), th, a); g.g.up.copy(g.g.position).normalize(); g.g.lookAt(V().setFromSphericalCoords(RAD + 9 + g.i * 2, th, a + .1)); g.L.rotation.z = -Math.sin(T0 * 6 + g.i) * .45; g.Q.rotation.z = -g.L.rotation.z; }
  for (const m of machines.values()) { if (m.s < 1) m.s = Math.min(1, m.s + dt * 5); if (m.b.q > 0 || m.t === 'electro' && m.b.q) m.run += dt * (BUILD[m.t].gen ? m.b.q / m.b.cap : m.b.pow ? Math.max(.25, Math.min(1, Math.abs(m.b.f))) : 1) * (m.t === 'camel' ? 1 : 1 + .1 * Au.levelOf(m.t, S?.up)); if (m.bad) m.warn.position.copy(m.up).multiplyScalar(RAD + HG[m.i] + 3.9 + Math.sin(T0 * 4) * .15); } pace(dt); drawMachines(); drawDeco();
  if (S) { camelT += dt; if (Math.abs(S.time - camelT) > 3) camelT = S.time; else camelT += (S.time - camelT) * Math.min(1, dt); }
  drawHoses(now); crates.count = 0; const q = T0 * .9 % 1; for (const b of beltRun) { D.matrix.copy(b.m).setPosition(b.a.x + (b.b.x - b.a.x) * q, b.a.y + (b.b.y - b.a.y) * q, b.a.z + (b.b.z - b.a.z) * q); if (crates.count < MAXI) { crates.setMatrixAt(crates.count, D.matrix); crates.setColorAt(crates.count++, K.set(b.c)); } } if (beltRun.length) flushI(crates);
  for (const v of avatars.values()) if (v.to) { v.g.position.lerp(v.to.p, Math.min(1, dt * 10)); by.copy(v.g.position).normalize(); bz.copy(v.to.f).negate(); bx.crossVectors(by, bz).normalize(); bz.crossVectors(bx, by); view.makeBasis(bx, by, bz); v.g.quaternion.setFromRotationMatrix(view); const h = RAD + LEVEL - v.g.position.length(); v.pose(v.to.straw, v.to.mouth, v.to.full, v.to.pail, dt, v.to.use, h > .95); if (h > 1.9) heads.push([v.g.position.clone().addScaledVector(by, 1.5), by.clone(), h - 1.5]); }
  if (isWet()) heads.push([cam.position.clone().addScaledVector(P.f, .7).addScaledVector(P.n, -.45), P.n, deep + .45]); drift(cam, P.n, T0, isWet(), heads); heads.length = 0;
  if (on && now - tHud > 120) { tHud = now; hud(); ambience(); } if (on) compass(); if (on && now - tPos > 100) { tPos = now; send({ a: 'pos', p: P.n.clone().multiplyScalar(RAD + P.alt).toArray().map(v => +v.toFixed(3)), f: P.f.toArray().map(v => +v.toFixed(3)), u: use, t: target }); }
  if (post()) paint(R, scene, cam, { blur: LOOK.blur ? 1 : 0, rich: LOOK.step === 2, near: playing && !globe, sun: U.uSun.value, day: U.uDay.value, wet: isWet(), up: P.n, tint: murkLight.copy(fog.color).multiplyScalar(1.6), dt: dt || .016 }); else { R.setRenderTarget(null); R.info.autoReset = true; R.render(scene, cam); }
}
buildPlanet(crewPick, sizePick); home(); const size = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = aspect(); cam.fov = aspect() < 1 ? 86 : 72; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
requestAnimationFrame(frame);
window.__ozean = { machines, look: LOOK, sound: soundState, P, cam, aim, V, up, side, wet, ground, home, stick, get shore() { return shore; }, get at() { return at; }, get g() { return { RAD, GRID, CELLS, OFFICE, START, H, cellAt, dist }; }, get S() { return S; }, get G() { return G; }, get layout() { return layout; }, get solo() { return solo; }, slot: pickSlot, globe: setGlobe, draw: () => R.info.render };
