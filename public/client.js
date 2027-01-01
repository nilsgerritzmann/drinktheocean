import * as T from 'three';
import { R as RAD, M as GRID, CELLS, DIR, NB, BACK, H, CAP, LAND, START, OFFICE, cellAt, corners, dist, isOffice, at } from './globe.js';
import { TOTAL, STRAWS, MOUTHS, PAILS, GEAR, BUILD, UP, VALUE, FINDS, World } from './sim.js';
const $ = id => document.getElementById(id), ONLINE = !!window.ONLINE;
const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const fmt = (v, d = 0) => {
  if (v < 1000) return v.toLocaleString('de-DE', { maximumFractionDigits: v < 100 ? Math.max(d, v % 1 ? 1 : 0) : 0 });
  const u = ['', ' Tsd.', ' Mio.', ' Mrd.', ' Bio.', ' Brd.', ' Trio.']; let k = 0; while (v >= 999.5 && k < 6) { v /= 1000; k++; }
  return v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 }) + u[k];
};
const euro = v => fmt(v) + ' €';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };


// ---------- Zustand vom Spiel (Server oder lokal)
let S = null, me = 0, G = { straw: 0, mouth: 0, pail: 0, m: 0, p: 0, inv: {} }, layout = new Map(), peers = [], playing = false;
const LV = new Uint8Array(CELLS).fill(80); for (let i = 0; i < CELLS; i++) if (!CAP[i]) LV[i] = 0; // Füllstand je Feld, 0 bis 80
const surf = i => H[i] + Math.max(0, -H[i]) * LV[i] / 80;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), up = (i, v = V()) => v.fromArray(DIR, i * 3);
const P = { n: up(START), alt: LAND, vy: 0, f: V(0, 0, -1), s: V(1, 0, 0), pitch: -.12, ground: true, swim: false, c: START };

// ---------- Szene
const R = new T.WebGLRenderer({ canvas: $('view'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), SKY = new T.Color('#5cc3f2'), SPACE = new T.Color('#16233f'); scene.background = SKY.clone(); const fog = new T.Fog('#a5dcf3', 70, 220);
const cam = new T.PerspectiveCamera(72, 1, .05, 900); scene.add(cam);
const hemi = new T.HemisphereLight('#e9fbff', '#d8a86a', 1.7); scene.add(hemi);
const sun = new T.DirectionalLight('#fff1d0', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 }); scene.add(sun, sun.target);
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .8, ...o });
const M = { coral: mat('#ff5a4e'), white: mat('#ffffff'), ink: mat('#3b4a52'), blue: mat('#2f8fd8'), teal: mat('#12a5b8'), yellow: mat('#ffc933'), wood: mat('#b87943'), leaf: mat('#3fa65a'), leaf2: mat('#6dbb4a'), glass: mat('#c8f5ff', { transparent: true, opacity: .55 }), steel: mat('#a9bcc2'), pink: mat('#ff9db0'), bone: mat('#f6ecd6'), rock: mat('#a98f86') };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const cyl = (r, r2, h, m, x = 0, y = 0, z = 0, n = 12) => { const o = new T.Mesh(new T.CylinderGeometry(r, r2, h, n), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const ball = (r, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(new T.IcosahedronGeometry(r, 1), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const group = (...a) => { const g = new T.Group(); if (a.length) g.add(...a); return g; };
// Fasst alle festen, einfarbigen Teile einer Gruppe zu einem Netz zusammen (spart Zeichenaufrufe)
const PAINT = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), P = [], Q = [], K = [], gone = [], mv = Object.values(g.userData);
  (function walk(o) { if (mv.includes(o)) return; if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent && !o.material.map && o.material.side === T.FrontSide && !o.isInstancedMesh) {
    const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); P.push(q.attributes.position.array); Q.push(q.attributes.normal.array); const c = o.material.color; for (let i = 0; i < q.attributes.position.count; i++) K.push(c.r, c.g, c.b); gone.push(o); }
    for (const c of o.children) walk(c); })(g);
  for (const o of gone) o.removeFromParent(); const join = a => { const r = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(join(P), 3)); q.setAttribute('normal', new T.BufferAttribute(join(Q), 3)); q.setAttribute('color', new T.BufferAttribute(new Float32Array(K), 3));
  const m = new T.Mesh(q, PAINT); m.castShadow = m.receiveShadow = true; g.add(m); return g;
}
// Treibgut-Baukasten: Bretter, Seile, Fässer
const WOODS = ['#b9824c', '#a06c3c', '#c9965c', '#8f5f36'].map(c => mat(c)), ROPE = mat('#e6cf9a');
const wood = k => WOODS[((k % 4) + 4) % 4];
const planks = (w, d, y, n, m = .16, seed = 0) => { const g = group(); for (let i = 0; i < n; i++) { const b = box(w / n - .05, m, d - ((i * 7 + seed) % 3) * .07, wood(i * 3 + seed), (i + .5) * w / n - w / 2, y, ((i * 5 + seed) % 3 - 1) * .03); b.rotation.y = ((i * 13 + seed) % 5 - 2) * .008; g.add(b); } return g; };
const barrel = (c, y = 0) => group(cyl(.34, .34, .86, c, 0, y + .45, 0, 14), cyl(.37, .37, .07, M.ink, 0, y + .22, 0, 14), cyl(.37, .37, .07, M.ink, 0, y + .68, 0, 14));
const deck = seed => group(planks(1.9, 1.9, .24, 5, .14, seed), box(1.9, .14, .2, WOODS[3], 0, .1, -.65), box(1.9, .14, .2, WOODS[3], 0, .1, .65), cyl(.13, .13, .22, ROPE, -.86, .3, -.86, 8), cyl(.13, .13, .22, ROPE, .86, .3, .86, 8));


// ---------- Lage auf der Kugel: y zeigt vom Mittelpunkt weg, -z zur Seite d des Feldes
const bx = V(), by = V(), bz = V(), q0 = V();
const side = (i, s, v = V()) => { up(NB[i * 4 + s], v).sub(up(i, q0)); return v.addScaledVector(q0, -v.dot(q0)).normalize(); };
const SIZE = Float32Array.from({ length: CELLS }, (_, i) => (dist(i, NB[i * 4]) + dist(i, NB[i * 4 + 1])) / 4); // 1 = Feld von 2 m
function basis(i, d, h = H[i], m = new T.Matrix4()) { up(i, by); side(i, d, bz).negate(); bx.crossVectors(by, bz); m.makeBasis(bx, by, bz); return m.setPosition(by.x * (RAD + h), by.y * (RAD + h), by.z * (RAD + h)); }
function place(g, i, d = 0, h) { const m = basis(i, d, h); g.quaternion.setFromRotationMatrix(m); g.position.setFromMatrixPosition(m); return g; }

{ // Boden: jedes Feld eine Kachel, jede Tiefe in eigener Farbe
  const pos = [], col = [], tint = [[LAND, '#f4d38c'], [-.5, '#f0c584'], [-2, '#f2a06f'], [-3.5, '#ec7b7d'], [-5, '#c9609c'], [-6.5, '#8f59b3'], [-8, '#5c52ad'], [-10, '#38458c']].map(([h, c]) => [h, new T.Color(c)]);
  const color = h => { let k = 0; while (k < 6 && h < tint[k + 1][0]) k++; const [a, A] = tint[k], [b, B] = tint[k + 1]; return A.clone().lerp(B, Math.max(0, Math.min(1, (a - h) / (a - b)))); };
  const quad = (a, b, c, d, out, k) => { const e = b.clone().sub(a).cross(c.clone().sub(a)); if (e.dot(out) < 0) [b, d] = [d, b]; for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); col.push(k.r, k.g, k.b); } };
  for (let i = 0; i < CELLS; i++) {
    const c = corners(i).map(a => V(...a)), h = RAD + H[i], n = up(i), k = color(H[i]).multiplyScalar((i % GRID + (i / GRID | 0)) % 2 ? 1 : .965), E = [[0, 1], [1, 2], [2, 3], [3, 0]];
    quad(...c.map(v => v.clone().multiplyScalar(h)), n, k);
    for (let s = 0; s < 4; s++) { const l = RAD + H[NB[i * 4 + s]]; if (l < h) { const [a, b] = E[s]; quad(c[a].clone().multiplyScalar(h), c[a].clone().multiplyScalar(l), c[b].clone().multiplyScalar(l), c[b].clone().multiplyScalar(h), side(i, s), color(H[i]).multiplyScalar(.8)); } }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.receiveShadow = m.castShadow = true; scene.add(m);
}
// ---------- Wasser: pro Feld ein Deckel und vier Wände. Nur geänderte Felder werden neu berechnet
const seaP = new Float32Array(CELLS * 60), seaF = new Float32Array(CELLS * 20), seaI = new Uint32Array(CELLS * 30), CORN = new Float32Array(CELLS * 12);
for (let i = 0; i < CELLS; i++) { corners(i).forEach((c, k) => CORN.set(c, i * 12 + k * 3)); for (let q = 0; q < 5; q++) { const v = i * 20 + q * 4; seaI.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 30 + q * 6); if (q) { seaF[v] = seaF[v + 3] = 1; seaF[v + 1] = seaF[v + 2] = .25; } } }
function seaCell(i) {
  const put = (v, k, r) => { const o = i * 12 + k * 3; seaP[v * 3] = CORN[o] * r; seaP[v * 3 + 1] = CORN[o + 1] * r; seaP[v * 3 + 2] = CORN[o + 2] * r; }, b = i * 20, wet = LV[i] > 0, t = RAD + surf(i) - (wet ? .05 : 0);
  for (let k = 0; k < 4; k++) put(b + k, k, wet ? t : 0);
  for (let s = 0; s < 4; s++) { const j = NB[i * 4 + s], l = RAD + surf(j) - (LV[j] ? .05 : 0), on = wet && l < t - .01, v = b + 4 + s * 4, a = s, c = (s + 1) % 4; put(v, a, on ? t : 0); put(v + 1, a, on ? l : 0); put(v + 2, c, on ? l : 0); put(v + 3, c, on ? t : 0); }
}
for (let i = 0; i < CELLS; i++) seaCell(i);
const seaG = new T.BufferGeometry(), seaA = new T.BufferAttribute(seaP, 3).setUsage(T.DynamicDrawUsage); seaG.setAttribute('position', seaA); seaG.setAttribute('edge', new T.BufferAttribute(seaF, 1)); seaG.setIndex(new T.BufferAttribute(seaI, 1));
const seaU = { t: { value: 0 } }, seaM = new T.MeshStandardMaterial({ color: '#1aa0dc', transparent: true, opacity: .8, roughness: .2, metalness: .1, flatShading: true, side: T.DoubleSide });
seaM.onBeforeCompile = s => { s.uniforms.t = seaU.t; s.vertexShader = 'uniform float t;attribute float edge;varying float vE;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;vE=edge;float wl=length(position);if(wl>1.)transformed+=position/wl*(.05*sin(position.x*.6+t*1.4)+.05*sin(position.z*.7-t*1.1+position.y*.5));'); s.fragmentShader = 'varying float vE;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.8,1.),step(.01,vE)*.6);diffuseColor.a=mix(diffuseColor.a,.93,step(.01,vE));float fo=smoothstep(.86,.97,vE);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),fo);diffuseColor.a=mix(diffuseColor.a,1.,fo);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.0,.16,.26)*step(.01,vE);'); };
const sea = new T.Mesh(seaG, seaM); sea.frustumCulled = false; sea.receiveShadow = true; scene.add(sea);
const dirtyW = new Set();
function setWater(i, l) { if (LV[i] === l) return; LV[i] = l; dirtyW.add(i); for (let s = 0; s < 4; s++) dirtyW.add(NB[i * 4 + s]); }
function flushWater() { if (!dirtyW.size) return; for (const i of dirtyW) seaCell(i); seaA.clearUpdateRanges(); if (dirtyW.size < 160) for (const i of dirtyW) seaA.addUpdateRange(i * 60, 60); seaA.needsUpdate = true; dirtyW.clear(); }

// ---------- Deko (verschwindet, wo gebaut wird)
const deco = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function put(o, i, d = rnd() * 4 | 0) { bake(o); place(o, i, d); scene.add(o); deco.push([i, o]); return o; }
const palm = () => { const g = group(); for (let i = 0; i < 5; i++) { const c = cyl(.17 - i * .015, .2 - i * .015, 1, M.wood, i * i * .05, .5 + i * .95, 0, 7); c.rotation.z = -i * .07; g.add(c); } for (let i = 0; i < 7; i++) { const l = new T.Mesh(new T.ConeGeometry(.42, 2.7, 4), M.leaf); l.scale.z = .22; l.castShadow = true; const a = i / 7 * 6.28; l.position.set(.8 + Math.cos(a) * 1.1, 4.85, Math.sin(a) * 1.1); l.rotation.set(0, -a, -1.95, 'YXZ'); g.add(l); } g.add(ball(.19, M.wood, .75, 4.6, .2), ball(.17, M.wood, 1, 4.6, -.1)); return g; };
const umbrella = () => { const g = group(cyl(.05, .05, 2.5, M.white, 0, 1.25)); for (let i = 0; i < 8; i++) { const s = new T.Mesh(new T.ConeGeometry(1.7, .7, 3, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? M.white : M.coral); s.material.side = T.DoubleSide; s.position.y = 2.5; s.castShadow = true; g.add(s); } g.add(box(.9, .12, 2, M.yellow, 1.1, .2, 0)); return g; };
const coral = () => { const g = group(), m = [M.coral, M.pink, M.yellow][rnd() * 3 | 0]; for (let i = 0; i < 5; i++) { const c = cyl(.05, .13, .6 + rnd(), m, (rnd() - .5) * .9, .4, (rnd() - .5) * .9, 6); c.rotation.set((rnd() - .5) * .9, 0, (rnd() - .5) * .9); g.add(c); } return g; };
const rock = () => { const r = ball(.5 + rnd() * .6, M.rock, 0, .2); r.scale.y = .7; return group(r); };
const star = () => { const g = group(); for (let i = 0; i < 5; i++) { const c = new T.Mesh(new T.ConeGeometry(.12, .5, 4), M.coral); c.position.set(Math.cos(i * 1.257) * .22, .07, Math.sin(i * 1.257) * .22); c.rotation.set(0, -i * 1.257, -Math.PI / 2, 'YXZ'); g.add(c); } return g; };
const nearStart = i => { const s = dist(i, START); return s < 7 || dist(i, OFFICE) < 7; };
for (let i = 0, k = 0; i < CELLS; i++) { const r = rnd(); if (nearStart(i)) continue; if (H[i] > 0) { if (r < .05) put(palm(), i); else if (r < .065) put(rock(), i); else if (r < .085) put(star(), i); } else if (r < .016) { k++; put(r < .01 ? coral() : rock(), i); } }
put(umbrella(), at(2, 25, 28), 1); put(umbrella(), at(2, 24, 32), 0);
const ring = (m, a) => { const d = V(Math.sin(m / RAD) * Math.cos(a), Math.cos(m / RAD), Math.sin(m / RAD) * Math.sin(a)); return cellAt(d.x, d.y, d.z); };
const wreck = () => { const hull = group(); for (let i = 0; i < 9; i++) { const w = 2.6 * Math.sin((i + 1) / 10 * Math.PI) ** .6; for (const s of [-1, 1]) { const b = box(.22, 2.4, .5, M.wood, s * w / 2, 1, i * 1.05 - 4.2); b.rotation.z = -s * .28; hull.add(b); } } hull.add(box(.3, .3, 10, M.wood, 0, .15), cyl(.14, .18, 5.5, M.wood, .3, 2.6, 0), box(2.6, 1.5, .08, M.white, .3, 3.9, .1)); hull.rotation.z = .2; return group(hull); };
const whale = () => { const w = group(); for (let i = 0; i < 8; i++) { const t = new T.Mesh(new T.TorusGeometry(1.5 - Math.abs(i - 2) * .17, .1, 5, 10, Math.PI), M.bone); t.position.z = i * .9 - 3; t.castShadow = true; w.add(t); } w.add(box(.3, .25, 8, M.bone, 0, 1.5, .4), ball(1.1, M.bone, 0, .7, -4.3)); return w; };
for (const [m, a] of [[62, 1.2], [120, 3.9], [170, .4]]) put(wreck(), ring(m, a)); for (const [m, a] of [[75, 4.4], [140, 2]]) put(whale(), ring(m, a));
{ const g = group(cyl(2.3, 2.5, .5, M.steel, 0, .25, 0, 24), cyl(1.9, 1.9, .7, M.ink, 0, .45, 0, 24)), t = new T.Mesh(new T.TorusGeometry(.5, .12, 6, 14), M.steel); t.position.y = 1.2; g.add(t); put(g, ring(RAD * Math.PI - .5, 0)); } // der Stöpsel
const float = [], duck = () => { const b = ball(.5, M.yellow, 0, .25); b.scale.set(1, .75, 1.25); const k = new T.Mesh(new T.ConeGeometry(.12, .3, 6), M.coral); k.rotation.x = -Math.PI / 2; k.position.set(0, .82, -.75); return group(b, ball(.32, M.yellow, 0, .8, -.4), k, ball(.05, M.ink, .17, .9, -.64), ball(.05, M.ink, -.17, .9, -.64)); };
for (let i = 0, k = 0; k < 90 && i < 900; i++) { // treibt auf dem Wasser und bleibt liegen, wenn es weg ist
  const c = ring(k < 22 ? 30 + rnd() * 22 : 45 + rnd() * 180, rnd() * 6.28); if (!CAP[c] || H[c] > -.9) continue; const t = k++ % 5; let o;
  if (k % 30 === 3) { o = duck(); o.scale.setScalar(1.5); } else if (t < 2) { o = barrel([M.blue, M.yellow, M.coral][k % 3], -.45); o.rotation.z = 1.45; } else if (t === 2) o = planks(.9, .9, .1, 3, .8, k); else o = planks(1.1 + rnd(), 2.4, 0, 3, .12, k);
  const g = bake(group(o)); place(g, c, k % 4, surf(c)); scene.add(g); float.push({ g, c, p: rnd() * 6, q: g.quaternion.clone(), h: surf(c) });
}
const sky = group(); scene.add(sky); { const cm = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#bfe3f5', emissiveIntensity: .5, roughness: 1, fog: false }); for (let i = 0; i < 34; i++) { const c = group(), n = 3 + rnd() * 3 | 0; for (let k = 0; k < n; k++) { const b = new T.Mesh(new T.IcosahedronGeometry(2.6 + rnd() * 1.6 - Math.abs(k - n / 2) * .4, 2), cm); b.position.set((k - n / 2) * 3.2, rnd(), rnd() * 2); b.scale.y = .6; c.add(b); } const g = Math.acos(1 - 2 * (i + .5) / 34), a = i * 2.4; c.position.setFromSphericalCoords(RAD + 24 + rnd() * 14, g, a); c.quaternion.setFromUnitVectors(V(0, 1, 0), c.position.clone().normalize()); sky.add(c); } }
const gulls = [0, 1, 2, 3].map(i => { const l = box(.9, .05, .3, M.white, -.45), r = box(.9, .05, .3, M.white, .45), L = group(l), Q = group(r), b = ball(.2, M.white); b.scale.z = 2; const g = group(L, Q, b); scene.add(g); return { g, L, Q, i }; });
const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 900 }, () => V(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(600).toArray()).flat(), 3)), new T.PointsMaterial({ color: '#fff3d6', size: 2.2, sizeAttenuation: false, fog: false })); stars.frustumCulled = false; scene.add(stars);

function label(text, bg, fg, w = 512, h = 128, size = 84) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = `${size}px "Lilita One",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (!bg) { g.lineWidth = 14; g.strokeStyle = '#0b3a46'; g.lineJoin = 'round'; g.strokeText(text, w / 2, h / 2, w - 20); } g.fillText(text, w / 2, h / 2 + 4, w - 20); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
function office() { // Bretterbude, die das Wasser kauft
  const g = group(planks(6, 6, .2, 12, .3)), flag = box(.05, .9, 1.5, M.coral, 0, 7.2, .8); g.add(cyl(.07, .09, 3.4, WOODS[0], 0, 6, 0), flag);
  for (let r = 0; r < 4; r++) {
    const q = group(); for (let i = 0; i < 5; i++) { const b = box(5 + (i * 3 % 4) * .12, .5, .16, wood(i + r * 2), (i % 2 - .5) * .1, .65 + i * .53, 2.45); b.rotation.z = ((i * 7 + r) % 5 - 2) * .006; q.add(b); }
    q.add(cyl(.17, .2, 3.3, WOODS[1], 2.55, 1.8, 2.55, 8), cyl(.24, .24, .3, ROPE, 2.55, 2.9, 2.55, 8));
    for (let k = 0; k < 3; k++) for (let i = 0; i < 9 - k * 2; i++) { const l = new T.Mesh(new T.ConeGeometry(.5, 1.9, 5), k % 2 ? M.leaf : M.leaf2); l.scale.z = .25; l.castShadow = true; l.position.set((i - (8 - k * 2) / 2) * .72, 3.15 + k * .62, 3 - k * .85); l.rotation.x = Math.PI + .95; q.add(l); }
    const sign = new T.Mesh(new T.PlaneGeometry(4.3, 1), new T.MeshStandardMaterial({ map: label('AUSLEERSTATION', '#f3dfb4', '#7a3f1d'), roughness: 1 })); sign.position.set(0, 1.75, 2.62); sign.rotation.z = r % 2 ? .025 : -.02; q.add(box(4.5, 1.2, .1, WOODS[3], 0, 1.75, 2.55), sign);
    q.rotation.y = r * Math.PI / 2; g.add(q);
  }
  const roof = new T.Mesh(new T.ConeGeometry(4.3, 2, 4), M.leaf); roof.position.y = 4; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
  bake(g); place(g, OFFICE, 2); scene.add(g); return g;
}
let kiosk = office(); document.fonts?.load('80px "Lilita One"').then(() => { scene.remove(kiosk); kiosk = office(); }).catch(() => {});

// ---------- Gebäude
const waterColor = v => v <= 0 ? '#e8eef0' : v < 2 ? '#5f9a72' : v < 6 ? '#2fa8ea' : v < 20 ? '#aef2ff' : '#ffd84d';
const arrow = (m, y = .1) => { const a = new T.Mesh(new T.ConeGeometry(.32, .7, 3), m); a.rotation.x = -Math.PI / 2; a.scale.set(1.4, 1.4, .3); a.position.y = y; return a; };
const MAKE = { // Ausgang zeigt nach -z, Eingang liegt bei +z
  pump() { const r = cyl(.5, .5, 1.25, M.coral, 0, .95, 0, 16); r.rotation.z = Math.PI / 2; const g = group(deck(1), r), spin = group(); for (const x of [-.45, .45]) { const o = cyl(.54, .54, .1, M.ink, x, .95, 0, 16); o.rotation.z = Math.PI / 2; g.add(o); } const wheel = new T.Mesh(new T.TorusGeometry(.4, .07, 8, 18), M.yellow); wheel.rotation.y = Math.PI / 2; spin.add(wheel, box(.07, .78, .1, M.yellow), box(.07, .1, .78, M.yellow)); spin.position.set(.74, .95, 0); g.add(spin, cyl(.05, .07, 1.3, WOODS[0], -.2, 2, 0, 8)); const sail = group(); for (let i = 0; i < 4; i++) { const b = box(.3, .78, .04, i % 2 ? M.white : M.coral, 0, .48, 0); const q = group(b); q.rotation.z = i * Math.PI / 2; sail.add(q); } sail.position.set(-.2, 2.6, .12); g.add(sail); g.userData.spin = spin; g.userData.sail = sail; return g; },
  filter() { const g = group(deck(2), cyl(.62, .62, 1.5, M.glass, 0, 1.1, 0, 18), cyl(.56, .56, .34, M.yellow, 0, .58, 0, 18), cyl(.56, .56, .34, M.rock, 0, .96, 0, 18), cyl(.56, .56, .3, M.ink, 0, 1.3, 0, 18), cyl(.68, .6, .22, WOODS[0], 0, 1.92, 0, 12)); for (const [x, z] of [[-.66, 0], [.66, 0]]) g.add(box(.1, 1.7, .2, WOODS[1], x, 1.1, z)); g.add(cyl(.66, .66, .08, ROPE, 0, 1.55, 0, 18)); return g; },
  desal() { const a = barrel(M.blue, .3), b = barrel(M.pink, .3); a.position.set(-.42, 0, .1); b.position.set(.42, 0, .1); const pan = cyl(.8, .55, .3, M.steel, 0, 1.42, .05, 16), salt = ball(.5, M.white, 0, 1.5, .05); salt.scale.y = .55; return group(deck(3), a, b, pan, salt); },
  bottle() { const g = group(deck(4), planks(1.5, 1.2, .95, 4, .12, 2), box(1.4, .55, 1.05, WOODS[1], 0, .62)); for (const x of [-.45, 0, .45]) g.add(cyl(.15, .15, .5, M.glass, x, 1.27, 0, 12), cyl(.12, .12, .34, M.blue, x, 1.2, 0, 12), cyl(.06, .1, .18, M.coral, x, 1.6, 0, 8)); for (const x of [-.8, .8]) g.add(box(.1, 1.9, .1, WOODS[3], x, 1.2, 0)); const c = box(1.9, .05, 1.2, M.coral, 0, 2.15, 0); c.rotation.x = .12; g.add(c); return g; },
};
for (const k of ['filter', 'desal', 'bottle']) { const f = MAKE[k]; MAKE[k] = () => { const g = f(), i = cyl(.24, .24, .4, M.ink, 0, .45, .9), o = cyl(.3, .3, .4, M.coral, 0, .45, -.9); i.rotation.x = o.rotation.x = Math.PI / 2; const a = arrow(M.coral, 2.35); g.add(i, o, a); return g; }; }
MAKE.station = () => { const t = cyl(1, .28, .8, M.coral, 0, 1.9, 0, 18), s = new T.Mesh(new T.PlaneGeometry(1.5, .42), new T.MeshStandardMaterial({ map: label('AUSLEEREN', '#f3dfb4', '#7a3f1d') })); s.position.set(0, .75, .94); return group(deck(5), barrel(M.blue, .3), box(1.6, .5, .08, WOODS[3], 0, .75, .88), s, t, cyl(.95, .95, .05, M.teal, 0, 2.2, 0, 18), cyl(.04, .04, 1.6, WOODS[0], .8, 2, -.8), box(.05, .4, .7, M.yellow, .8, 2.7, -.45)); };
MAKE.pipe = () => { const a = cyl(.3, .3, 1.5, M.steel, -.3, .5, 0), b = cyl(.3, .3, 1.1, M.steel, .45, .9, 0); a.rotation.z = Math.PI / 2; return group(a, b, ball(.42, M.steel, .45, .5, 0), cyl(.38, .38, .16, M.ink, .45, 1.4, 0)); };
MAKE.belt = () => group(box(1.5, .16, 2, WOODS[0], 0, .5), box(1.1, .1, 2, M.ink, 0, .58), arrow(M.yellow, .7), box(1.4, .42, .2, WOODS[3], 0, .2), box(.6, .5, .6, M.yellow, 0, .9, .5));
MAKE.hammer = () => { const h = cyl(.09, .11, 1.9, WOODS[1], 0, .9), k = box(1, .45, .45, M.steel, 0, 1.75); const g = group(h, k); g.rotation.z = -.5; return group(g); };
const strawModel = t => { const c = [[M.coral, .03], [M.pink, .04], [M.yellow, .065], [M.leaf, .08], [M.coral, .12], [M.steel, .18], [M.ink, .14]][t], g = group(); for (let i = 0; i < 9; i++) g.add(cyl(c[1], c[1], .2, i % 2 ? M.white : c[0], 0, i * .2 - 1.3, 0, 12)); const b = cyl(c[1], c[1], .45, c[0], 0, .5, .18, 12); b.rotation.x = 1; g.add(b); if (t === 6) { const r = new T.Mesh(new T.TorusGeometry(.32, .07, 8, 20), M.coral); r.position.y = -1.5; g.add(r, ball(.25, M.ink, 0, -1.5, 0)); } return g; };
const pailModel = t => { const m = [M.yellow, M.yellow, M.steel, M.blue, M.white, M.coral][t], g = group(); if (t < 3) { const b = cyl(.5, .36, .8, m, 0, .4, 0, 18), r = new T.Mesh(new T.TorusGeometry(.5, .045, 6, 20), M.ink), h = new T.Mesh(new T.TorusGeometry(.5, .03, 6, 16, Math.PI), M.ink); r.rotation.x = Math.PI / 2; r.position.y = .8; h.position.y = .8; g.add(b, r, h, cyl(.45, .45, .04, M.teal, 0, .78, 0, 18)); } else { g.add(t === 3 ? cyl(.6, .5, 1, m, 0, .8, 0, 18) : box(1.1, .7, 1.8, m, 0, .75), t === 3 ? cyl(.54, .54, .04, M.teal, 0, 1.29, 0, 18) : box(.95, .05, 1.6, M.teal, 0, 1.1)); for (const x of [-.6, .6]) for (const z of t === 3 ? [0] : [-.6, .6]) { const w = cyl(.28, .28, .14, M.ink, x, .28, z, 14); w.rotation.z = Math.PI / 2; g.add(w); } } return g; };
const findModel = k => { const gold = mat('#ffc933', { metalness: .5, roughness: .3 }); if (k === 0) { const b = cyl(.16, .16, .6, M.leaf, 0, .2), n = cyl(.07, .1, .25, M.leaf, .42, .2); b.rotation.z = n.rotation.z = -Math.PI / 2; return group(b, n, cyl(.08, .08, .1, WOODS[0], .58, .2)); } if (k === 1) return group(box(1, .5, .7, WOODS[1], 0, .25), box(1.04, .25, .74, WOODS[3], 0, .62), box(.16, .3, .06, gold, 0, .5, .38), box(.1, .78, .76, gold, -.35, .38), box(.1, .78, .76, gold, .35, .38)); if (k === 2) return group(box(.35, .7, .4, M.ink, 0, .45), box(.35, .25, .75, M.ink, 0, .14, .2)); if (k === 3) { const r = new T.Mesh(new T.TorusGeometry(.5, .09, 6, 14, Math.PI), gold); r.rotation.z = Math.PI; r.position.y = .65; return group(r, box(.12, 1.3, .12, gold, 0, .8), box(.7, .12, .12, gold, 0, 1.25)); } if (k === 4) { const s = ball(.5, M.pink, 0, .15); s.scale.y = .35; return group(s, ball(.22, M.white, 0, .42)); } if (k === 5) return group(ball(.5, gold, 0, .5), cyl(.22, .22, .1, M.ink, 0, .5, .46), cyl(.5, .55, .15, gold, 0, .08)); if (k === 6) { const g = group(cyl(.42, .36, .3, gold, 0, .2, 0, 12)); for (let i = 0; i < 6; i++) g.add(ball(.1, i % 2 ? M.coral : gold, Math.cos(i * 1.047) * .38, .45, Math.sin(i * 1.047) * .38)); return g; } return group(box(.8, .5, .45, M.steel, 0, .3), box(.5, .3, .08, WOODS[0], 0, .62, -.09), box(.5, .3, .08, WOODS[0], 0, .62, .09)); };
const finds = new Map();
function drawFinds(l) { for (const f of finds.values()) scene.remove(f); finds.clear(); for (const [i, k, got] of l) if (!got) { const g = bake(findModel(k)); const s = new T.Sprite(new T.SpriteMaterial({ map: starT })); s.position.y = 1.9; s.scale.setScalar(.7); g.add(s); g.scale.setScalar(1.3); place(g, i, i % 4); g.userData = {}; scene.add(g); finds.set(i, g); } }
// Bildchen fürs Inventar: die echten Modelle, einmal fotografiert
const ICON = {};
function icons() { try {
  const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(112, 112); const s = new T.Scene(), c = new T.PerspectiveCamera(28, 1, .1, 50); s.add(new T.HemisphereLight('#ffffff', '#e0b070', 2.4)); const l = new T.DirectionalLight('#ffffff', 2.6); l.position.set(3, 6, 4); s.add(l);
  const shot = (k, g) => { s.add(g); const b = new T.Box3().setFromObject(g), m = b.getCenter(V()), d = b.getSize(V()).length() * 1.12; c.position.set(m.x + d * 1.15, m.y + d * .9, m.z + d * 1.45); c.lookAt(m); r.render(s, c); ICON[k] = r.domElement.toDataURL(); s.remove(g); };
  for (const k of [...Object.keys(BUILD), 'hammer']) shot(k, MAKE[k]()); STRAWS.forEach((_, t) => { const g = strawModel(t); g.rotation.z = .6; shot('straw' + t, group(g)); }); for (let t = 1; t < PAILS.length; t++) shot('pail' + t, pailModel(t)); r.dispose(); r.forceContextLoss();
} catch (e) { console.warn('Keine Bildchen', e); } }

const inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.count = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.setColorAt(0, new T.Color()); scene.add(o); return o; };
const wm = mat('#ffffff', { roughness: .35 }), MAXI = 6000;
const hubs = inst(new T.IcosahedronGeometry(.36, 1), wm, MAXI), arms = inst(new T.CylinderGeometry(.24, .24, 1, 8), wm, MAXI * 3);
const belts = inst(new T.BoxGeometry(1.5, .16, 2), mat('#b9824c'), MAXI), chev = inst((() => { const g = new T.ConeGeometry(.34, .6, 3); g.rotateX(-Math.PI / 2); g.scale(1, .12, 1); return g; })(), mat('#ffffff'), MAXI), strap = inst(new T.BoxGeometry(1.1, .18, 2), mat('#4a5a62'), MAXI), legs = inst(new T.BoxGeometry(1.4, .42, .2), mat('#8f5f36'), MAXI), crates = inst(new T.BoxGeometry(.72, .5, .72), mat('#ffffff'), MAXI), hoses = inst(new T.CylinderGeometry(.09, .09, 1, 6), mat('#2f6f8f'), 2400);
const warnT = label('!', null, '#ff5a4e', 128, 128, 120), starT = label('★', null, '#ffd84d', 128, 128, 90), machines = new Map(), D = new T.Object3D(), K = new T.Color(), X4 = new T.Matrix4();
const setM = (m, b, x, y, z, rx, sx, sy, sz, c) => { if (m.count >= m.instanceMatrix.count) return; D.position.set(x, y, z); D.rotation.set(rx, 0, 0); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(m.count, b ? X4.multiplyMatrices(b, D.matrix) : D.matrix); m.setColorAt(m.count++, K.set(c)); };
const flushI = (...l) => { for (const m of l) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } };
const Y = V(0, 1, 0), tube = (m, a, b, c, r = 1) => { if (m.count >= m.instanceMatrix.count) return; const d = b.clone().sub(a), l = d.length(); D.position.copy(a).addScaledVector(d, .5); D.quaternion.setFromUnitVectors(Y, d.divideScalar(l || 1)); D.scale.set(r, l + .05, r); D.updateMatrix(); m.setMatrixAt(m.count, D.matrix); m.setColorAt(m.count++, K.set(c)); };
const isSink = i => isOffice(i) || layout.get(i)?.t === 'station';
const joins = (i, s) => { const j = NB[i * 4 + s], k = BACK[i * 4 + s]; if (isSink(j)) return true; const b = layout.get(j); if (!b || b.t === 'belt') return false; if (b.t === 'pipe' || b.t === 'pump') return true; return k === (b.d + 2) % 4 || (b.t !== 'bottle' && k === b.d); };
const spot = (i, h) => up(i).multiplyScalar(RAD + h);
let beltRun = [];
function drawLayout(l) {
  layout = new Map(l.map(([i, t, d, q, v, s, cap]) => [i, { i, t, d, q, v, s, cap }]));
  const all = [hubs, arms, belts, strap, chev, legs]; for (const m of all) m.count = 0; beltRun = [];
  for (const [i, o] of deco) o.visible = !layout.has(i);
  for (const [i, m] of machines) { const b = layout.get(i); if (!b || b.t !== m.t) { scene.remove(m.g); machines.delete(i); } }
  for (const b of layout.values()) {
    const i = b.i, z = SIZE[i];
    if (b.t === 'pipe') {
      const c = waterColor(b.q > .001 ? b.v : 0), m = basis(i, 0); setM(hubs, m, 0, .45, 0, 0, 1, 1, 1, c);
      for (let s = 0; s < 4; s++) if (joins(i, s)) { const j = NB[i * 4 + s], h = H[j], mid = up(i).add(up(j)).normalize(); tube(arms, spot(i, H[i] + .45), mid.clone().multiplyScalar(RAD + H[i] + .45), c); if (h < H[i] - .1) tube(arms, mid.clone().multiplyScalar(RAD + H[i] + .6), mid.multiplyScalar(RAD + h + .3), c, 1.15); }
    } else if (b.t === 'belt') {
      const m = basis(i, b.d); setM(belts, m, 0, .5, 0, 0, z, 1, z, b.s === 'end' ? '#c9877f' : '#ffffff'); setM(strap, m, 0, .52, 0, 0, z, 1, z, '#ffffff'); setM(chev, m, 0, .62, 0, 0, 1, 1, 1, '#ffc933'); setM(legs, m, 0, .2, 0, 0, z, 1, 1, '#ffffff');
      if (b.q > .001) { const j = NB[i * 4 + b.d]; beltRun.push({ a: spot(i, H[i] + .84), b: spot(j, (isOffice(j) ? H[i] : H[j]) + .84), m, c: waterColor(b.v / VALUE.bottle) }); }
    } else {
      let m = machines.get(i);
      if (!m) { m = { t: b.t, i, g: bake(MAKE[b.t]()), warn: new T.Sprite(new T.SpriteMaterial({ map: warnT })), s: .1 }; m.g.add(m.warn); scene.add(m.g); machines.set(i, m); }
      place(m.g, i, b.d); m.b = b; m.warn.visible = !['ok', 'full', 'slow'].includes(b.s);
    }
  }
  flushI(...all);
}
// Saugschläuche: von jeder Pumpe zum nächsten nassen Feld
const mark = new Uint32Array(CELLS); let markN = 0, hoseAt = 0;
function nextWet(i) { markN++; let ring = [i], best = -1, bd = 1e9, extra = 0; mark[i] = markN; for (let r = 0; r < 120 && ring.length; r++) { const n = []; for (const c of ring) { if (LV[c]) { const d = dist(i, c); if (d < bd) { bd = d; best = c; } } for (let s = 0; s < 4; s++) { const j = NB[c * 4 + s]; if (mark[j] !== markN) { mark[j] = markN; n.push(j); } } } if (best >= 0 && ++extra > 2) break; ring = n; } return best; }
function drawHoses() {
  const l = [...machines.values()].filter(m => m.t === 'pump'); if (l.length) { const m = l[hoseAt++ % l.length]; m.to = nextWet(m.i); } hoses.count = 0;
  for (const m of l) if (m.to >= 0 && m.b.s !== 'dry') { const a = up(m.i), b = up(m.to), n = 12; let p = spot(m.i, H[m.i] + .5); for (let k = 1; k <= n; k++) { const v = a.clone().lerp(b, k / n).normalize(), c = cellAt(v.x, v.y, v.z), q = v.multiplyScalar(RAD + (k === n ? surf(c) - .1 : Math.max(H[c], surf(c)) + .12)); tube(hoses, p, q, '#ffffff'); p = q; } }
  flushI(hoses);
}
const STATE = { ok: 'Läuft', full: 'Voll ausgelastet', slow: 'Läuft gebremst, dahinter ist zu wenig Platz', dry: 'Trocken. Setz sie näher ans Wasser oder kauf längere Schläuche', nopipe: 'Kein Abfluss. Leg ein Rohr zur Ausleerstation', blocked: 'Staut sich. Das Wasser kommt nirgends an', pipecap: 'Rohrnetz ist voll. Bau ein zweites Netz oder dickere Rohre', nobelt: 'Kein Band bis zur Ausleerstation', noinput: 'Es kommt kein Wasser an', dirty: 'Das Wasser muss vorher durch einen Filter', end: 'Endet im Nichts. Muss bis zur Ausleerstation führen' };

// ---------- Mitspieler
const avatars = new Map(), SHIRT = ['#ff5a4e', '#ffc933', '#3fa65a', '#9a5cb0', '#ff9db0', '#12a5b8', '#ffffff', '#f08a24'];
function avatar(id, name) {
  const s = mat(SHIRT[id % 8]), skin = mat('#e9b48a'), g = group(cyl(.3, .36, .8, s, 0, .85), ball(.3, skin, 0, 1.5), cyl(.52, .52, .05, M.yellow, 0, 1.68), cyl(.26, .3, .22, M.yellow, 0, 1.8), box(.16, .5, .2, skin, -.16, .25), box(.16, .5, .2, skin, .16, .25));
  const st = cyl(.05, .05, .9, M.coral, .1, 1.3, -.55); st.rotation.x = -1; const tag = new T.Sprite(new T.SpriteMaterial({ map: label(name, null, '#ffffff'), depthTest: false })); tag.scale.set(2, .5, 1); tag.position.y = 2.4; g.add(st, tag); scene.add(g);
  return { g, st, to: null, name };
}
function syncPeers(list) {
  peers = list; const seen = new Set();
  for (const [id, name, p, f, straw, use] of list) { if (id === me || !p) continue; seen.add(id); let a = avatars.get(id); if (!a) avatars.set(id, a = avatar(id, name)); const fresh = !a.to; a.to = { p: V(...p), f: V(...f), straw, use }; if (fresh) a.g.position.copy(a.to.p); }
  for (const [id, a] of avatars) if (!seen.has(id)) { scene.remove(a.g); avatars.delete(id); }
}

// ---------- Werkzeug in der Hand
const hand = new T.Group(); cam.add(hand); let handKey = '';
function holdTool(k) {
  const id = k + (G[k] ?? ''); if (id === handKey) return; handKey = id; hand.clear(); let g = null;
  if (k === 'straw') { g = strawModel(G.straw); g.scale.setScalar(.4); g.position.set(.3, -.27, -.55); g.rotation.set(1.05, .25, .1); }
  else if (k === 'pail' && G.pail) { g = pailModel(G.pail); g.scale.setScalar(G.pail < 3 ? .42 : .36); g.position.set(.42, -.62, -.95); g.rotation.set(.25, .3, 0); }
  else if (k === 'hammer') { g = MAKE.hammer(); g.scale.setScalar(.3); g.position.set(.4, -.55, -.8); g.rotation.y = 1.2; }
  else if (BUILD[k] && G.inv[k] > 0) { g = MAKE[k](); g.scale.setScalar(.15); g.position.set(.42, -.42, -.85); g.rotation.y = .5; }
  if (g) { g.traverse(o => { o.castShadow = o.receiveShadow = false; }); hand.add(g); }
}
const drops = inst(new T.IcosahedronGeometry(.045, 0), mat('#4fdcef', { roughness: .2 }), 60); drops.castShadow = false;

// ---------- Verbindung: Server oder Solo im selben Code
let send = () => {}, solo = null, emptying = 0, pend = null;
const gear = g => { if (g.m + g.p < G.m + G.p - .001) emptying = performance.now(); G = g; };
const handle = m => {
  if (m.k === 'hi') { me = m.id; S = m.s; G = m.g; for (let i = 0; i < CELLS; i++) setWater(i, m.w.charCodeAt(i) - 40); drawLayout(m.l); drawFinds(m.f); hud(); if (m.away) toast(`Während du weg warst: ${fmt(m.away.litres)} Liter weg, ${euro(m.away.money)} verdient`, 0, 9000); }
  else if (m.k === 's') { S = m.s; for (let i = 0; i < m.d.length; i += 2) setWater(m.d[i], m.d[i + 1]); if (m.p) syncPeers(m.p); }
  else if (m.k === 'g') gear(m.g);
  else if (m.k === 'l') drawLayout(m.l);
  else if (m.k === 'no') toast(m.t, 1);
  else if (m.k === 'e') for (const e of m.e) { const w = ONLINE ? e.who + ': ' : ''; if (e.k === 'done') finish(); else if (e.k === 'join') toast(e.who + ' ist da'); else if (e.k === 'find') { const f = finds.get(e.i); if (f) { scene.remove(f); finds.delete(e.i); } toast(`${w}${e.n} gefunden, ${euro(e.v)}`, 0, 4000); ding(); } else { toast(w + e.n); ding(); } }
  else if (m.k === 'bye') { closed = true; toast(m.t, 1, 1e9); }
};
let closed = false;
function connect(name) {
  const u = new URL(location.href); let w = u.searchParams.get('w');
  if (!/^[a-z0-9]{6,24}$/.test(w || '')) { w = Array.from(crypto.getRandomValues(new Uint8Array(14)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); u.searchParams.set('w', w); history.replaceState(null, '', u); }
  let pid = mem.get('ozean-pid'); if (!pid) { pid = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); mem.set('ozean-pid', pid); }
  let wait = 500;
  const open = () => {
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = () => { wait = 500; ws.send(JSON.stringify({ a: 'join', w, pid, name })); };
    ws.onmessage = e => handle(JSON.parse(e.data));
    ws.onclose = () => { if (closed) return; toast('Verbindung weg, ich versuche es neu', 1); setTimeout(open, wait = Math.min(8000, wait * 2)); };
    send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  }; open();
}
function startSolo(fresh) {
  let save = null; if (!fresh) try { save = JSON.parse(mem.get('ozean-solo-2')); } catch {}
  let w; try { w = new World(save); } catch { w = new World(); }
  w.players.set('ich', {}); w.solve(); w.changed.clear(); let v = w.version;
  send = m => { const e = w.act('ich', m, 'Du'); if (e) handle({ k: 'no', t: e }); };
  const mine = () => ({ ...w.me('ich'), inv: { ...w.me('ich').inv } });
  solo = { w, last: performance.now(), step() { const n = performance.now(), dt = (n - this.last) / 1000; if (dt < .1) return; this.last = n; if (dt > 5) { w.last = Date.now() - dt * 1000; w.catchUp(Date.now()); } else w.tick(dt); if (w.dirty) w.solve(); if (w.version !== v) { v = w.version; handle({ k: 'l', l: w.layout() }); } if (w.events.length) handle({ k: 'e', e: w.events.splice(0) }); handle({ k: 'g', g: mine() }); handle({ k: 's', s: w.state(), d: w.delta() }); } };
  handle({ k: 'hi', id: 0, g: mine(), s: w.state(), l: w.layout(), w: w.water(), f: w.finds, away: w.away });
}
const saveSolo = () => solo && mem.set('ozean-solo-2', JSON.stringify(solo.w.save()));
setInterval(saveSolo, 5000); addEventListener('pagehide', saveSolo);

// ---------- Ton
let ac, slurp, mute = mem.get('ozean-stumm') === '1';
function audio() { if (ac) return; try { ac = new AudioContext(); } catch { return; } const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i / 900 + Math.sin(i / 5000) * 4)); const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3; slurp = ac.createGain(); slurp.gain.value = 0; s.connect(f).connect(slurp).connect(ac.destination); s.start(); }
function ding() { if (!ac || mute) return; [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .08; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .26); }); }


// ---------- Oberfläche
const SLOTS = ['straw', 'pail', 'pipe', 'pump', 'filter', 'station', 'desal', 'bottle', 'belt', 'hammer'], NAMES = { straw: 'Strohhalm', pail: 'Eimer', hammer: 'Abbauen' }; let slot = 0, rot = 0; const cells = [];
SLOTS.forEach((k, i) => { const d = el('div', 'slot'), im = el('img'); im.alt = ''; d.append(el('i', '', (i + 1) % 10), im, el('b'), el('span'), el('u')); $('bar').append(d); cells.push(d); });
const upCost = k => S.up[k] < UP[k].max ? Math.round(UP[k].base * UP[k].grow ** S.up[k]) : Infinity, partCost = k => Math.round(BUILD[k].cost * BUILD[k].grow ** (BUILD[k].grow > 1 ? S.n[k] : 0));
function toast(t, bad, ms = 2600) { const same = [...$('toast').children].find(e => e.textContent === t); if (same) return; const d = el('div', bad ? 'bad' : '', t); $('toast').append(d); while ($('toast').children.length > 4) $('toast').firstChild.remove(); setTimeout(() => d.remove(), ms); }
const text = (e, t) => { if (e.textContent !== t) e.textContent = t; }, has = k => k === 'hammer' ? layout.size > 0 : k === 'straw' || (k === 'pail' ? G.pail > 0 : G.inv[k] > 0);
function goal() {
  const c = {}; for (const b of layout.values()) c[b.t] = (c[b.t] || 0) + 1; const carry = t => c[t] || G.inv[t] > 0;
  if (S.done) return 'Der Ozean ist leer.';
  if (S.earned < 2) return G.m >= MOUTHS[G.mouth].v - .01 ? 'Mund voll! Lauf zur Ausleerstation. Der Pfeil oben zeigt den Weg.' : 'Geh ans Wasser, schau es an und halte die Maustaste gedrückt.';
  if (!G.mouth) return 'Spuck weiter Wasser aus. Drück E und kauf dir für 8 € einen größeren Mund.';
  if (!G.pail && S.earned > 30) return 'Für 60 € gibt es einen Eimer. Der passt neben den Mund.';
  if (S.earned < BUILD.pump.need) return `Ab ${euro(BUILD.pump.need)} verdient gibt es Pumpen.`;
  if (!carry('pump')) return 'Drück E und kauf eine Pumpe und ein paar Rohre.';
  if (!c.pump) return 'Drück 4 und stell die Pumpe zwischen Wasser und Ausleerstation.';
  if (!S.litres && !c.pipe) return 'Drück 3 und zieh mit gedrückter Maustaste ein Rohr von der Pumpe zur Ausleerstation.';
  if ([...layout.values()].some(b => b.s === 'dry')) return 'Eine Pumpe sitzt auf dem Trockenen. Drück 0, bau sie ab und stell sie weiter draußen wieder auf.';
  if (S.earned > BUILD.filter.need && !carry('filter')) return 'Ein Filter verdreifacht den Literpreis. Setz ihn zwischen Pumpe und Station, der Pfeil zeigt zur Station.';
  if (S.earned > BUILD.station.need * 2 && !carry('station')) return 'Der Weg wird weit? Kauf eine eigene Ausleerstation und stell sie an die Küste.';
  if (S.earned > BUILD.desal.need && !carry('desal')) return 'Entsalztes Wasser bringt 8 € pro Liter. Der Entsalzer braucht gefiltertes Wasser.';
  if (S.earned > BUILD.bottle.need && !carry('bottle')) return 'Abgefüllt ist Wasser dreimal so viel wert. Der Abfüller braucht ein Fließband bis zur Station.';
  return '';
}
function hud() {
  if (!S) return; text($('money'), euro(S.money)); text($('income'), `${fmt(S.cash, 1)} € pro Sekunde von allein`);
  const pct = S.left / TOTAL * 100, n = pct > 99 ? 4 : 2; $('seafill').style.height = pct + '%'; text($('seapct'), pct.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n }) + ' %'); text($('level'), `noch ${fmt(S.left)} L`);
  text($('goal'), goal()); text($('crew'), ONLINE ? `${peers.length} von 16 da: ${peers.map(p => p[1]).join(', ')}` : '');
  const cap = MOUTHS[G.mouth].v, full = G.m / cap; $('face').style.setProperty('--f', full); $('mouth').classList.toggle('full', full > .995); text($('mouthtext'), full > .995 ? 'Mund voll!' : `${fmt(G.m, 1)} von ${fmt(cap)} L`);
  SLOTS.forEach((k, i) => { const d = cells[i], own = has(k), t = k === 'straw' ? k + G.straw : k === 'pail' ? k + G.pail : k, im = d.children[1]; d.className = 'slot' + (i === slot ? ' on' : '') + (own ? '' : ' none'); const src = own && ICON[t] || ''; if (im.dataset.s !== src) { im.dataset.s = src; if (src) im.src = src; else im.removeAttribute('src'); } im.hidden = !src; text(d.children[2], own ? NAMES[k] || BUILD[k].name : ''); text(d.children[3], own && BUILD[k] ? '' + G.inv[k] : ''); d.children[4].style.height = k === 'pail' && own ? G.p / PAILS[G.pail].v * 100 + '%' : 0; });
  holdTool(SLOTS[slot]); if (!$('shop').hidden) shop();
}
const rows = {};
function row(parent, k, act, img) { if (rows[k]) return rows[k]; const d = el('div', 'buy'), im = el('img'), t = el('div'), n = el('b'), i = el('p'), b = el('button'); im.alt = ''; b.onclick = act; t.append(n, i); d.append(im, t, b); parent.append(d); return rows[k] = { n, i, b, d, im, img }; }
const pic = (r, k) => { const s = ICON[k] || ''; if (r.im.dataset.s !== s) { r.im.dataset.s = s; if (s) r.im.src = s; } r.im.hidden = !s; };
function shop() {
  text($('shopmoney'), euro(S.money));
  for (const [k, info] of [['mouth', v => `Fasst ${fmt(v)} statt ${fmt(MOUTHS[G.mouth].v)} Liter`], ['straw', v => `Trinkt ${fmt(v, 1)} statt ${fmt(STRAWS[G.straw].v, 1)} Liter pro Sekunde`], ['pail', v => `Trägt ${fmt(v)} Liter zusätzlich zum Mund`]]) { const t = GEAR[k][G[k] + 1], r = row($('mine'), k, () => send({ a: 'gear', id: k })); pic(r, k === 'mouth' ? '' : k + Math.min(G[k] + 1, GEAR[k].length - 1)); text(r.n, t ? t.name : GEAR[k][G[k]].name); text(r.i, t ? info(t.v) : 'Größer geht es nicht'); text(r.b, t ? euro(t.cost) : 'Hast du'); r.b.disabled = !t || S.money < t.cost; }
  for (const k in BUILD) { const b = BUILD[k], r = row($('parts'), k, () => send({ a: 'part', t: k })), lock = S.earned < b.need, c = partCost(k) * b.pack; pic(r, k); r.d.classList.toggle('locked', lock); text(r.n, `${b.pack > 1 ? b.pack + ' × ' : ''}${b.name}`); text(r.i, lock ? `Ab ${euro(b.need)} insgesamt verdient` : b.info); text(r.b, euro(c)); r.b.disabled = lock || S.money < c; if (!r.back) { r.back = el('button', 'back', ''); r.back.onclick = () => send({ a: 'sell', t: k }); r.d.append(r.back); } r.back.hidden = !(G.inv[k] > 0); text(r.back, `${G.inv[k]} dabei, zurückgeben`); }
  for (const k in UP) { const u = UP[k], q = row($('ours'), 'up' + k, () => send({ a: 'up', id: k })), c = upCost(k), lock = S.earned < u.need; q.im.hidden = true; text(q.n, `${u.name}, Stufe ${S.up[k]}`); text(q.i, lock ? `Ab ${euro(u.need)} insgesamt verdient` : u.info); text(q.b, c === Infinity ? 'Fertig' : euro(c)); q.b.disabled = lock || S.money < c; }
}
function openShop(on) { $('shop').hidden = !on; if (on) { shop(); document.exitPointerLock?.(); } else lock(); }
$('close').onclick = () => openShop(false);
$('invite').hidden = !ONLINE; $('invite').onclick = async () => { try { await navigator.clipboard.writeText(location.href); text($('invite'), 'Kopiert. Schick ihn deinen Freunden'); } catch { text($('invite'), location.href); } };
$('reset').hidden = ONLINE; let sure = 0; $('reset').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); text($('reset'), 'Wirklich? Alles ist weg. Nochmal klicken'); setTimeout(() => text($('reset'), 'Neuen Ozean anfangen'), 4000); return; } sure = 0; startSolo(true); home(); openShop(false); };
function finish() { $('endtext').textContent = `${fmt(TOTAL)} Liter, ausgetrunken in ${Math.round(S.time / 60)} Minuten. Auf der anderen Seite der Erde liegt ein Stöpsel. Das hätte auch schneller gehen können.`; $('end').hidden = false; document.exitPointerLock?.(); }
$('endok').onclick = () => { $('end').hidden = true; lock(); };

// ---------- Eingabe
const key = {}; let down = false, locked = false, freeLook = false, dragR = false, lastCell = null, globe = false; const GV = V();
function lock() { if (freeLook) { $('resume').hidden = true; return; } try { const p = $('view').requestPointerLock(); p?.catch?.(() => setTimeout(() => { if (!locked) fallback(); }, 200)); } catch { fallback(); } }
function fallback() { if (freeLook) return; freeLook = true; $('resume').hidden = true; toast('Umsehen: rechte Maustaste ziehen oder Pfeiltasten', 0, 7000); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); down = false; $('resume').hidden = locked || freeLook || !playing || !$('shop').hidden || !$('end').hidden; });
document.addEventListener('pointerlockerror', fallback);
$('resume').onclick = lock;
const turn = a => P.f.applyAxisAngle(P.n, a);
addEventListener('mousemove', e => { if (!playing || !(locked || (freeLook && dragR))) return; const mx = Math.max(-150, Math.min(150, e.movementX)), my = Math.max(-150, Math.min(150, e.movementY)); if (globe) { const r = V(1, 0, 0).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); GV.applyAxisAngle(u, -mx * .004).applyAxisAngle(r, -my * .004); return; } turn(-mx * .0023); P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - my * .0023)); });
$('view').addEventListener('mousedown', e => { if (!playing) return; if (e.button === 2) { dragR = true; return; } if (e.button) return; if (!locked && !freeLook) { lock(); return; } down = true; lastCell = null; });
addEventListener('mouseup', e => { if (e.button === 2) dragR = false; else { down = false; lastCell = null; } }); addEventListener('contextmenu', e => playing && e.preventDefault());
addEventListener('wheel', e => { if (!playing || !$('shop').hidden) return; for (let k = 1; k <= 10; k++) { const s = (slot + Math.sign(e.deltaY) * k + 20) % 10; if (has(SLOTS[s])) { pickSlot(s); break; } } }, { passive: true });
function pickSlot(i) { slot = i; down = false; hud(); }
let shore = START; { let b = 1e9; for (let i = 0; i < CELLS; i++) if (CAP[i]) { const d = dist(i, OFFICE) + dist(i, START) * .5; if (d < b) { b = d; shore = i; } } }
const home = () => { // neben der Ausleerstation, Blick auf Station und Wasser zugleich
  const w = up(shore), e = up(OFFICE).sub(w).normalize(), r = V().crossVectors(w, e).normalize(); P.n.copy(w).addScaledVector(e, 9 / RAD).addScaledVector(r, 9.5 / RAD).normalize(); P.f.copy(r).negate().addScaledVector(e, -.12); P.f.addScaledVector(P.n, -P.f.dot(P.n)).normalize(); P.pitch = -.14; P.s.set(1, 0, 0); P.alt = LAND; P.vy = 0; };
const setGlobe = on => { globe = on; if (on) GV.copy(P.n); down = false; $('hud').classList.toggle('far', on); };
addEventListener('keydown', e => {
  if (!playing || e.target.tagName === 'INPUT') return; if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; key[e.code] = true;
  if (/^Digit\d$/.test(e.code)) pickSlot((+e.code[5] + 9) % 10);
  if (e.code === 'KeyE') { setGlobe(false); openShop($('shop').hidden); } if (e.code === 'KeyH') home(); if (e.code === 'KeyG' || e.code === 'Tab') setGlobe(!globe);
  if (e.code === 'KeyM') { mute = !mute; mem.set('ozean-stumm', mute ? '1' : '0'); toast(mute ? 'Ton aus' : 'Ton an'); }
  if (e.code === 'KeyR') { const b = aim.cell >= 0 && layout.get(aim.cell); if (b && !['pipe', 'pump', 'station'].includes(b.t)) send({ a: 'turn', i: aim.cell }); else rot = (rot + 1) % 4; }
});
addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; down = false; });
$('go').onsubmit = e => { e.preventDefault(); const name = $('name').value.trim() || 'Gast'; mem.set('ozean-name', name); audio(); $('start').hidden = true; $('hud').hidden = false; playing = true; ONLINE ? connect(name) : startSolo(); lock(); };
$('name').value = mem.get('ozean-name') || ''; $('mode').textContent = ONLINE ? 'Wer diesen Link öffnet, landet in derselben Welt.' : matchMedia('(pointer:coarse)').matches ? 'Bitte am Computer spielen, am Handy fehlt noch die Steuerung.' : location.hostname.endsWith('.github.io') ? 'Testseite. Hier spielst du allein, dein Stand bleibt in diesem Browser.' : 'Solo-Version. Dein Stand wird in diesem Browser gespeichert.';
window.claude?.hot?.snapshot?.(() => { saveSolo(); return {}; });

// ---------- Zielen und Bauen
const aim = { cell: -1, water: -1, at: V() }, dir = V();
const ghost = group(box(1.96, .08, 1.96, new T.MeshBasicMaterial({ transparent: true, opacity: .6 }), 0, .06), arrow(M.coral, .5)); ghost.children[0].castShadow = false; ghost.visible = false; scene.add(ghost);
function look() {
  cam.getWorldDirection(dir); aim.cell = aim.water = -1; const v = V();
  for (let t = .3; t < 15; t += .07) {
    v.copy(cam.position).addScaledVector(dir, t); const r = v.length() - RAD, c = cellAt(v.x, v.y, v.z), b = layout.get(c), h = H[c] + (isOffice(c) ? 4 : b ? b.t === 'pipe' || b.t === 'belt' ? .6 : 2 : 0);
    if (aim.water < 0 && LV[c] && r < surf(c)) { aim.water = c; aim.at.copy(v); if (slot < 2) return; }
    if (r < h) { if (!isOffice(c)) aim.cell = c; return; }
  }
}
function facing(i) { let best = 0, bd = -2; const s = V(); for (let k = 0; k < 4; k++) { const d = side(i, k, s).dot(P.f); if (d > bd) { bd = d; best = k; } } return (best + rot) % 4; }
let use = 0, target = -1;
function interact() {
  const t = SLOTS[slot], i = aim.cell, b = i >= 0 ? layout.get(i) : null; use = 0; target = -1;
  ghost.visible = !!(i >= 0 && BUILD[t] && G.inv[t] > 0 && !b);
  if (ghost.visible) { place(ghost, i, facing(i), Math.max(H[i], surf(i))); ghost.scale.setScalar(SIZE[i]); ghost.children[0].material.color.set(LV[i] ? '#ff3b2e' : '#35e07a'); ghost.children[1].visible = !['pipe', 'pump', 'station'].includes(t); }
  if (down && $('shop').hidden) {
    if (slot < 2) {
      if (aim.water < 0 || dist(P.c, aim.water) > 8.5) for (let m = 1; m < 8; m += .5) { const v = P.n.clone().addScaledVector(P.f, m / RAD).normalize(), c = cellAt(v.x, v.y, v.z); if (LV[c]) { aim.water = c; aim.at.copy(v).multiplyScalar(RAD + surf(c)); break; } } // Blick geht zu weit: nächstes Wasser davor
      const full = slot ? G.p >= PAILS[G.pail].v - .01 : G.m >= MOUTHS[G.mouth].v - .01;
      if (slot && !G.pail) toast('Du hast noch keinen Eimer', 1, 900); else if (aim.water < 0) toast('Schau aufs Wasser', 1, 900); else if (dist(P.c, aim.water) > 8.5) toast('Geh näher ans Wasser', 1, 900); else if (full) toast(slot ? 'Eimer voll! Ab zur Ausleerstation' : 'Mund voll! Ab zur Ausleerstation', 1, 1500); else { use = slot + 1; target = aim.water; }
    } else if (i >= 0 && lastCell !== i) {
      const drag = lastCell != null, prev = lastCell;
      if (t === 'hammer') { if (b) send({ a: 'remove', i }); else if (!drag) toast('Hier steht nichts', 1, 900); lastCell = i; }
      else if (!drag || t === 'pipe' || t === 'belt') {
        let d = facing(i); if (drag && t === 'belt') for (let s = 0; s < 4; s++) if (NB[prev * 4 + s] === i) { send({ a: 'turn', i: prev, d: s }); d = (BACK[prev * 4 + s] + 2) % 4; }
        if (!b) send({ a: 'build', t, i, d }); lastCell = i;
      }
    }
  }
  const inf = $('info');
  if (b) { const k = [b.i, b.t, b.s, b.q, b.v].join(); inf.hidden = false; if (inf.dataset.k !== k) { inf.dataset.k = k; const bad = !['ok', 'full'].includes(b.s); inf.replaceChildren(el('b', '', BUILD[b.t].name)); if (b.t === 'station') inf.append(el('div', '', 'Hier kannst du Mund und Eimer leeren')); else { inf.append(el('div', '', `${fmt(b.q, 1)} von ${fmt(b.cap, 1)} Liter pro Sekunde`)); if (b.q > .001) inf.append(el('div', '', `Wert: ${fmt(b.v, 1)} € pro Liter`)); inf.append(el('div', bad ? 'bad' : '', STATE[b.s])); } } } else inf.hidden = true; if (!$('shop').hidden) inf.hidden = true;
}
function compass() { // Weg zur nächsten Ausleerstation
  let best = OFFICE, bd = dist(P.c, OFFICE); for (const b of layout.values()) if (b.t === 'station') { const d = dist(P.c, b.i); if (d < bd) { bd = d; best = b.i; } }
  const v = up(best), r = V().crossVectors(P.f, P.n); $('arrow').style.transform = `rotate(${Math.atan2(v.dot(r), v.dot(P.f))}rad)`; text($('way'), `Ausleerstation ${Math.round(bd)} m`);
}

// ---------- Laufen, Schwimmen, Springen
const solid = c => { if (isOffice(c)) return 99; const b = layout.get(c); return H[c] + (b && b.t !== 'pipe' && b.t !== 'belt' && c !== P.c ? 2 : 0); };
function move(dt) {
  const f = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0), s = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0), l = Math.hypot(f, s) || 1;
  turn(((key.ArrowLeft ? 1 : 0) - (key.ArrowRight ? 1 : 0)) * dt * 2); P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch + ((key.ArrowUp ? 1 : 0) - (key.ArrowDown ? 1 : 0)) * dt * 1.5));
  const sp = (P.swim ? 5 : key.ShiftLeft ? 12 : 7.5) * dt / l / (RAD + P.alt), right = V().crossVectors(P.f, P.n), step = P.swim ? 2.3 : 1.15, rr = .35 / RAD;
  const free = n => [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => { const v = n.clone().addScaledVector(P.f, a * rr).addScaledVector(right, b * rr); return solid(cellAt(v.x, v.y, v.z)) <= P.alt + step; });
  if (f || s) { const stuck = !free(P.n); for (const [a, b] of [[f, s], [f, 0], [0, s]]) { if (!a && !b) continue; const n = P.n.clone().addScaledVector(P.f, a * sp).addScaledVector(right, b * sp).normalize(); if (stuck || free(n)) { P.n.copy(n); break; } } }
  for (const v of [P.f, P.s]) v.addScaledVector(P.n, -v.dot(P.n)).normalize(); P.c = cellAt(P.n.x, P.n.y, P.n.z);
  const g = H[P.c], top = surf(P.c) - 1.15; P.swim = LV[P.c] > 0 && g < top && P.alt <= top + .1;
  if (P.swim) { P.vy = 0; P.alt += (top - P.alt) * Math.min(1, dt * 6); if (key.Space) { P.vy = 3.5; P.alt += .11; } }
  else { if (key.Space && P.ground) { P.vy = 7; P.ground = false; } P.vy -= 20 * dt; P.alt += P.vy * dt; if (P.alt <= g) { P.alt = P.ground || g - P.alt < .4 ? g : Math.min(g, P.alt + dt * 14); P.vy = 0; P.ground = true; } else if (P.alt > g + .05) P.ground = false; }
}
const view = new T.Matrix4(), tilt = new T.Quaternion(), aspect = () => innerWidth / innerHeight;
function camera(dt) {
  const far = !playing || globe; stars.visible = far; scene.fog = far ? null : fog; scene.background.copy(far ? SPACE : SKY); hand.visible = !far; sky.visible = true;
  if (far) { if (!playing) { const a = T0 * .07 + .5; GV.set(Math.cos(a) * .75, .72, Math.sin(a) * .75).normalize(); } const d = RAD * (aspect() < 1 ? 5 : 3); cam.position.copy(GV).multiplyScalar(d); const u = playing ? V(0, 1, 0).applyQuaternion(cam.quaternion) : V(0, 1, 0); cam.up.copy(u); cam.lookAt(0, 0, 0); cam.setViewOffset(innerWidth, innerHeight, playing || aspect() < 1 ? 0 : -innerWidth * .2, 0, innerWidth, innerHeight); hemi.position.copy(GV); sun.position.copy(cam.position).addScaledVector(V(1, 0, 0).applyQuaternion(cam.quaternion), -130).addScaledVector(u, 110); sun.target.position.set(0, 0, 0); return; }
  if (cam.view?.enabled) cam.clearViewOffset(); eye += (P.alt - eye) * Math.min(1, dt * 14); cam.position.copy(P.n).multiplyScalar(RAD + eye + 1.62); bz.copy(P.f).negate(); bx.crossVectors(P.n, bz); view.makeBasis(bx, P.n, bz); cam.quaternion.setFromRotationMatrix(view).multiply(tilt.setFromAxisAngle(V(1, 0, 0), P.pitch));
  hemi.position.copy(P.n); sun.target.position.copy(P.n).multiplyScalar(RAD + P.alt); sun.position.copy(sun.target.position).addScaledVector(P.n, 62).addScaledVector(P.s, 38).addScaledVector(V().crossVectors(P.n, P.s), 22);
}
let eye = P.alt, last = performance.now(), tHud = 0, tPos = 0, T0 = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; T0 += dt;
  solo?.step(); const on = playing && S; if (on && !globe && $('shop').hidden && $('end').hidden) move(dt); camera(dt); cam.updateMatrixWorld();
  if (on && !globe) { look(); interact(); } else { use = 0; ghost.visible = false; $('info').hidden = true; }
  const k = use === 2; hand.position.y = use === 1 ? Math.sin(T0 * 22) * .012 : k ? -.12 + Math.sin(T0 * 7) * .1 : Math.sin(T0 * 2) * .006; hand.rotation.x = use === 1 ? -.12 : k ? Math.sin(T0 * 7) * .15 : 0;
  drops.count = 0; const spit = now - emptying < 250 && on && !globe; if (use || spit) { const n = P.n, sz = .5 + Math.min(4, (use ? G.straw : G.mouth) * .35), a = use ? aim.at : cam.position.clone().addScaledVector(dir, 3).addScaledVector(n, -1.4), m = cam.position.clone().addScaledVector(dir, .5).addScaledVector(n, -.35), o = V(); for (let i = 0; i < 22; i++) { const q = (T0 * 1.6 + i / 22) % 1; o.lerpVectors(a, m, use ? q : 1 - q).addScaledVector(n, spit ? Math.sin(q * 3.1) * .5 : 0).addScaledVector(P.f, Math.sin(i * 9) * .1); setM(drops, null, o.x, o.y, o.z, 0, sz, sz, sz, '#ffffff'); } flushI(drops); }
  if (slurp) slurp.gain.value += (((use || spit) && !mute ? .12 : 0) - slurp.gain.value) * .2;
  seaU.t.value = T0; flushWater(); $('under').style.opacity = on && !globe && LV[P.c] && eye + 1.62 < surf(P.c) ? .55 : 0;
  for (const f of float) { const wet = LV[f.c] > 0, h = wet ? surf(f.c) : H[f.c] + .3; f.h += (h - f.h) * Math.min(1, dt * 3); up(f.c, f.g.position).multiplyScalar(RAD + f.h + (wet ? Math.sin(T0 * 1.3 + f.p) * .05 : 0)); f.g.quaternion.copy(f.q); if (wet) { f.g.rotateX(Math.sin(T0 * 1.1 + f.p) * .09); f.g.rotateZ(Math.cos(T0 * .9 + f.p) * .09); } }
  for (const g of finds.values()) { const s = g.children.find(c => c.isSprite); s.position.y = 1.9 + Math.sin(T0 * 3 + g.position.x) * .15; }
  sky.rotation.y = T0 * .006; for (const g of gulls) { const a = T0 * (.16 + g.i * .03) + g.i * 2, th = .26 + g.i * .08; g.g.position.setFromSphericalCoords(RAD + 9 + g.i * 2 + Math.sin(T0 + g.i), th, a); g.g.up.copy(g.g.position).normalize(); g.g.lookAt(V().setFromSphericalCoords(RAD + 9 + g.i * 2, th, a + .1)); g.L.rotation.z = -Math.sin(T0 * 6 + g.i) * .45; g.Q.rotation.z = -g.L.rotation.z; }
  for (const m of machines.values()) { if (m.s < 1) m.s = Math.min(1, m.s + dt * 5); m.g.scale.setScalar(m.s * SIZE[m.i]); if (m.g.userData.spin && m.b.q > 0) { m.g.userData.spin.rotation.x += dt * 7; m.g.userData.sail.rotation.z += dt * 4; } m.warn.position.y = 3.9 + Math.sin(T0 * 4) * .15; }
  drawHoses(); crates.count = 0; const q = T0 * .9 % 1; for (const b of beltRun) { D.matrix.copy(b.m).setPosition(b.a.x + (b.b.x - b.a.x) * q, b.a.y + (b.b.y - b.a.y) * q, b.a.z + (b.b.z - b.a.z) * q); if (crates.count < MAXI) { crates.setMatrixAt(crates.count, D.matrix); crates.setColorAt(crates.count++, K.set(b.c)); } } if (beltRun.length) flushI(crates);
  for (const v of avatars.values()) if (v.to) { v.g.position.lerp(v.to.p, Math.min(1, dt * 10)); by.copy(v.g.position).normalize(); bz.copy(v.to.f).negate(); bx.crossVectors(by, bz).normalize(); bz.crossVectors(bx, by); view.makeBasis(bx, by, bz); v.g.quaternion.setFromRotationMatrix(view); v.st.scale.setScalar(1 + v.to.straw * .35); v.g.children[1].position.y = 1.5 + (v.to.use ? Math.sin(T0 * 20) * .03 : 0); }
  if (on && now - tHud > 120) { tHud = now; hud(); } if (on) compass(); if (on && now - tPos > 100) { tPos = now; send({ a: 'pos', p: P.n.clone().multiplyScalar(RAD + P.alt).toArray().map(v => +v.toFixed(3)), f: P.f.toArray().map(v => +v.toFixed(3)), u: use, t: target }); }
  R.render(scene, cam);
}
home(); const size = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = aspect(); cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
icons(); requestAnimationFrame(frame);
window.__ozean = { P, shore, aim, LV, V, up, side, get S() { return S; }, get G() { return G; }, get layout() { return layout; }, get solo() { return solo; }, slot: pickSlot, globe: setGlobe, draw: () => R.info.render };
