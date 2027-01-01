import * as T from 'three';
import { N, C, H, TOTAL, SHELF, SHELF_LEFT, LAND, OFFICE, SPAWN, DIRS, TOOLS, BUILD, UP, VALUE, World, idx, isOffice } from './sim.js';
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
let S = null, me = 0, myTool = 0, layout = new Map(), peers = [], playing = false;
const P = { x: SPAWN.x, y: LAND, z: SPAWN.z, vy: 0, yaw: 0, pitch: -.12, ground: true, swim: false };

// ---------- Szene
const R = new T.WebGLRenderer({ canvas: $('view'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(); scene.background = new T.Color('#5cc3f2'); scene.fog = new T.Fog('#a5dcf3', 80, 240);
const cam = new T.PerspectiveCamera(72, 1, .05, 400); scene.add(cam); cam.rotation.order = 'YXZ';
scene.add(new T.HemisphereLight('#e9fbff', '#d8a86a', 1.7));
const sun = new T.DirectionalLight('#fff1d0', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 160 }); scene.add(sun, sun.target);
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

{ // Gelände: ein Quader-Relief, jede Terrasse in eigener Farbe
  const pos = [], col = [], tint = [[LAND, '#f4d38c'], [SHELF[0], '#eebb7c'], [SHELF[1], '#f0937a'], [SHELF[2], '#d76d92'], [SHELF[3], '#9a5cb0'], [SHELF[4], '#5f52ab'], [SHELF[5], '#3c478c']].map(([h, c]) => [h, new T.Color(c)]);
  const grass = new T.Color('#83c552'), color = h => { if (h > LAND + .1) return grass.clone(); if (h >= LAND) return tint[0][1].clone(); for (let k = 0; k < 6; k++) if (h >= tint[k + 1][0]) return tint[k + 1][1].clone().lerp(tint[k][1], (h - tint[k + 1][0]) / (tint[k][0] - tint[k + 1][0])); return tint[6][1].clone(); };
  const quad = (a, b, c, d, k) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(k.r, k.g, k.b); } };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const h = H[idx(x, z)], X = x * C, Z = z * C, k = color(h).multiplyScalar((x + z) % 2 ? 1 : .965);
    quad([X, h, Z], [X, h, Z + C], [X + C, h, Z + C], [X + C, h, Z], k);
    const wall = color(h).multiplyScalar(.8);
    const low = (a, b) => a < 0 || b < 0 || a >= N || b >= N ? h : H[idx(a, b)];
    let o;
    if ((o = low(x, z - 1)) < h) quad([X + C, h, Z], [X + C, o, Z], [X, o, Z], [X, h, Z], wall);
    if ((o = low(x, z + 1)) < h) quad([X, h, Z + C], [X, o, Z + C], [X + C, o, Z + C], [X + C, h, Z + C], wall);
    if ((o = low(x - 1, z)) < h) quad([X, h, Z], [X, o, Z], [X, o, Z + C], [X, h, Z + C], wall);
    if ((o = low(x + 1, z)) < h) quad([X + C, h, Z + C], [X + C, o, Z + C], [X + C, o, Z], [X + C, h, Z], wall);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.receiveShadow = m.castShadow = true; scene.add(m);
  const far = new T.Mesh(new T.RingGeometry(1, 400, 4, 1), mat('#83c552')); far.geometry.dispose(); // Dünen rundherum
  const s = new T.Shape([[-300, -300], [460, -300], [460, 460], [-300, 460]].map(p => new T.Vector2(...p))); s.holes.push(new T.Path([[0, 0], [0, 160], [160, 160], [160, 0]].map(p => new T.Vector2(...p))));
  far.geometry = new T.ShapeGeometry(s); far.rotation.x = Math.PI / 2; far.material.side = T.DoubleSide; far.position.y = LAND + 5.1; scene.add(far);
}
// Wasser
const W = 46, seaG = new T.PlaneGeometry(136, 136, W, W); seaG.rotateX(-Math.PI / 2);
const sea = new T.Mesh(seaG, new T.MeshStandardMaterial({ color: '#1aa0dc', transparent: true, opacity: .8, roughness: .18, metalness: .1, flatShading: true, side: T.DoubleSide })); sea.position.set(80, 0, 72); sea.receiveShadow = true; scene.add(sea);
const wave = (x, z, t) => .07 * Math.sin(x * .35 + t * 1.3) + .06 * Math.sin(z * .45 - t * 1.1 + x * .12);

// ---------- Deko (verschwindet, wo gebaut wird)
const deco = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function put(o, x, z, r = rnd() * 6.3) { const i = idx(x, z); bake(o); o.position.set(x * C + 1, H[i], z * C + 1); o.rotation.y = r; scene.add(o); deco.push([i, o]); return o; }
const palm = () => { const g = group(); for (let i = 0; i < 5; i++) { const c = cyl(.17 - i * .015, .2 - i * .015, 1, M.wood, i * i * .05, .5 + i * .95, 0, 7); c.rotation.z = -i * .07; g.add(c); } for (let i = 0; i < 7; i++) { const l = new T.Mesh(new T.ConeGeometry(.42, 2.7, 4), M.leaf); l.scale.z = .22; l.castShadow = true; const a = i / 7 * 6.28; l.position.set(.8 + Math.cos(a) * 1.1, 4.85, Math.sin(a) * 1.1); l.rotation.set(0, -a, -1.95, 'YXZ'); g.add(l); } g.add(ball(.19, M.wood, .75, 4.6, .2), ball(.17, M.wood, 1, 4.6, -.1)); return g; };
const umbrella = () => { const g = group(cyl(.05, .05, 2.5, M.white, 0, 1.25)); for (let i = 0; i < 8; i++) { const s = new T.Mesh(new T.ConeGeometry(1.7, .7, 3, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? M.white : M.coral); s.material.side = T.DoubleSide; s.position.y = 2.5; s.castShadow = true; g.add(s); } g.add(box(.9, .12, 2, M.yellow, 1.1, .2, 0)); return g; };
const coral = () => { const g = group(), m = [M.coral, M.pink, M.yellow][rnd() * 3 | 0]; for (let i = 0; i < 5; i++) { const c = cyl(.05, .13, .6 + rnd(), m, (rnd() - .5) * .9, .4, (rnd() - .5) * .9, 6); c.rotation.set((rnd() - .5) * .9, 0, (rnd() - .5) * .9); g.add(c); } return g; };
const rock = () => { const r = ball(.5 + rnd() * .6, M.rock, 0, .2); r.scale.y = .7; return group(r); };
const star = () => { const g = group(); for (let i = 0; i < 5; i++) { const c = new T.Mesh(new T.ConeGeometry(.12, .5, 4), M.coral); c.position.set(Math.cos(i * 1.257) * .22, .07, Math.sin(i * 1.257) * .22); c.rotation.set(0, -i * 1.257, -Math.PI / 2, 'YXZ'); g.add(c); } return g; };
for (let i = 0; i < 400; i++) {
  const x = 4 + rnd() * (N - 8) | 0, z = 4 + rnd() * (N - 8) | 0, h = H[idx(x, z)];
  if (Math.abs(x - 40) < 4 || (x > 41 && x < 52 && z > 62)) continue;
  if (Math.abs(h - LAND) < .01) { if (i % 4 === 0) put(palm(), x, z); else if (i % 9 === 1) put(rock(), x, z); else if (i % 9 === 2) put(star(), x, z); }
  else if (i % 2) put(rnd() < .55 ? coral() : rock(), x, z);
}
put(umbrella(), 35, 69, .4); put(umbrella(), 31, 70, 1.9);
{ const hull = group(); for (let i = 0; i < 9; i++) { const w = 2.6 * Math.sin((i + 1) / 10 * Math.PI) ** .6; for (const s of [-1, 1]) { const b = box(.22, 2.4, .5, M.wood, s * w / 2, 1, i * 1.05 - 4.2); b.rotation.z = -s * .28; hull.add(b); } } hull.add(box(.3, .3, 10, M.wood, 0, .15), cyl(.14, .18, 5.5, M.wood, .3, 2.6, 0), box(2.6, 1.5, .08, M.white, .3, 3.9, .1)); hull.rotation.z = .2; put(group(hull), 22, 38, .7); }
{ const w = group(); for (let i = 0; i < 8; i++) { const t = new T.Mesh(new T.TorusGeometry(1.5 - Math.abs(i - 2) * .17, .1, 5, 10, Math.PI), M.bone); t.position.z = i * .9 - 3; t.castShadow = true; w.add(t); } w.add(box(.3, .25, 8, M.bone, 0, 1.5, .4), ball(1.1, M.bone, 0, .7, -4.3)); put(w, 55, 30, 2.2); }
{ const g = group(cyl(2.3, 2.5, .5, M.steel, 0, .25, 0, 24), cyl(1.9, 1.9, .7, M.ink, 0, .45, 0, 24)); const t = new T.Mesh(new T.TorusGeometry(.5, .12, 6, 14), M.steel); t.position.y = 1.2; g.add(t); put(g, 40, 36, 0); } // der Stöpsel

const float = [], duck = () => { const b = ball(.5, M.yellow, 0, .25); b.scale.set(1, .75, 1.25); const k = new T.Mesh(new T.ConeGeometry(.12, .3, 6), M.coral); k.rotation.x = -Math.PI / 2; k.position.set(0, .82, -.75); return group(b, ball(.32, M.yellow, 0, .8, -.4), k, ball(.05, M.ink, .17, .9, -.64), ball(.05, M.ink, -.17, .9, -.64)); };
for (let i = 0; i < 34; i++) { // treibt auf dem Wasser und bleibt liegen, wenn es weg ist
  const a = rnd() * 6.28, r = (i < 9 ? 20 + rnd() * 5 : 4 + rnd() * 21) * C, k = i % 5; let o;
  if (i === 3) { o = duck(); o.scale.setScalar(1.5); } else if (k < 2) { o = barrel([M.blue, M.yellow, M.coral][i % 3], -.45); o.children.forEach(c => { c.castShadow = true; }); const q = group(o); o.rotation.z = 1.45; o = q; } else if (k === 2) { o = group(planks(.9, .9, .1, 3, .8, i)); } else o = group(planks(1.1 + rnd(), 2.4, 0, 3, .12, i));
  o.rotation.y = rnd() * 6; const x = 80 + Math.cos(i < 9 ? 1.1 + rnd() : a) * r, z = 72 + Math.sin(i < 9 ? 1.1 + rnd() : a) * r; bake(o); scene.add(o); float.push({ o, x, z, p: rnd() * 6, g: H[idx(x / C | 0, z / C | 0)] });
}
const sky = group(); scene.add(sky); { const cm = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#bfe3f5', emissiveIntensity: .55, roughness: 1, fog: false }); for (let i = 0; i < 15; i++) { const c = group(), a = i / 15 * 6.28 + rnd() * .3, n = 4 + rnd() * 3 | 0; for (let k = 0; k < n; k++) { const b = new T.Mesh(new T.IcosahedronGeometry(6 + rnd() * 5 - Math.abs(k - n / 2), 2), cm); b.position.set((k - n / 2) * 8, rnd() * 3, rnd() * 5); b.scale.y = .62; c.add(b); } c.position.set(Math.cos(a) * 170, 46 + rnd() * 34, Math.sin(a) * 170); c.rotation.y = -a + 1.57; sky.add(c); } }
const gulls = [0, 1, 2, 3].map(i => { const l = box(.9, .05, .3, M.white, -.45), r = box(.9, .05, .3, M.white, .45), L = group(l), Q = group(r), b = ball(.2, M.white); b.scale.z = 2; const g = group(L, Q, b); scene.add(g); return { g, L, Q, i }; });
const foam = new T.InstancedMesh(new T.BoxGeometry(1, .05, 1), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75 }), 1500); foam.count = 0; foam.frustumCulled = false; scene.add(foam); let foamKey = '';
function shore(level) { // weißer Saum überall, wo Wasser auf Land trifft
  const wet = i => H[i] < level - .02, k = H.reduce((a, h) => a + (h < level - .02), 0) + ''; if (k === foamKey) return; foamKey = k; const o = new T.Object3D(); let n = 0;
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) if (wet(idx(x, z))) for (const [a, b] of DIRS) if (!wet(idx(x + a, z + b)) && n < 1500) { o.position.set(x * C + 1 + a * .88, 0, z * C + 1 + b * .88); o.scale.set(a ? .26 : 2, 1, b ? .26 : 2); o.updateMatrix(); foam.setMatrixAt(n++, o.matrix); }
  foam.count = n; foam.instanceMatrix.needsUpdate = true;
}

function label(text, bg, fg, w = 512, h = 128, size = 84) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.font = `${size}px "Lilita One",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (!bg) { g.lineWidth = 14; g.strokeStyle = '#0b3a46'; g.lineJoin = 'round'; g.strokeText(text, w / 2, h / 2, w - 20); } g.fillText(text, w / 2, h / 2 + 4, w - 20); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
function office() { // Bretterbude, die das Wasser kauft
  const g = group(planks(6, 6, .2, 12, .3)), flag = box(.05, .9, 1.5, M.coral, 0, 7.2, .8); g.add(cyl(.07, .09, 3.4, WOODS[0], 0, 6, 0), flag);
  for (let r = 0; r < 4; r++) {
    const q = group(); for (let i = 0; i < 5; i++) { const b = box(5 + (i * 3 % 4) * .12, .5, .16, wood(i + r * 2), (i % 2 - .5) * .1, .65 + i * .53, 2.45); b.rotation.z = ((i * 7 + r) % 5 - 2) * .006; q.add(b); }
    q.add(cyl(.17, .2, 3.3, WOODS[1], 2.55, 1.8, 2.55, 8), cyl(.24, .24, .3, ROPE, 2.55, 2.9, 2.55, 8));
    for (let k = 0; k < 3; k++) for (let i = 0; i < 9 - k * 2; i++) { const l = new T.Mesh(new T.ConeGeometry(.5, 1.9, 5), k % 2 ? M.leaf : M.leaf2); l.scale.z = .25; l.castShadow = true; l.position.set((i - (8 - k * 2) / 2) * .72, 3.15 + k * .62, 3 - k * .85); l.rotation.x = Math.PI + .95; q.add(l); }
    const sign = new T.Mesh(new T.PlaneGeometry(4.3, 1), new T.MeshStandardMaterial({ map: label('WASSERBÜRO', '#f3dfb4', '#7a3f1d'), roughness: 1 })); sign.position.set(0, 1.75, 2.62); sign.rotation.z = r % 2 ? .025 : -.02; q.add(box(4.5, 1.2, .1, WOODS[3], 0, 1.75, 2.55), sign);
    q.rotation.y = r * Math.PI / 2; g.add(q);
  }
  const roof = new T.Mesh(new T.ConeGeometry(4.3, 2, 4), M.leaf); roof.position.y = 4; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
  bake(g); g.position.set((OFFICE.x + 1.5) * C, LAND, (OFFICE.z + 1.5) * C); scene.add(g); return g;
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
const inst = (g, m, n) => { const o = new T.InstancedMesh(g, m, n); o.count = 0; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.setColorAt(0, new T.Color()); scene.add(o); return o; };
const wm = mat('#ffffff', { roughness: .35 }), MAXI = 6000;
const hubs = inst(new T.IcosahedronGeometry(.36, 1), wm, MAXI), arms = inst(new T.CylinderGeometry(.24, .24, 1, 8), wm, MAXI * 2);
const belts = inst(new T.BoxGeometry(1.5, .16, 2), mat('#b9824c'), MAXI), chev = inst((() => { const g = new T.ConeGeometry(.34, .6, 3); g.rotateX(-Math.PI / 2); g.scale(1, .12, 1); return g; })(), mat('#ffffff'), MAXI), strap = inst(new T.BoxGeometry(1.1, .18, 2), mat('#4a5a62'), MAXI), legs = inst(new T.BoxGeometry(1.4, .42, .2), mat('#8f5f36'), MAXI), crates = inst(new T.BoxGeometry(.72, .5, .72), mat('#ffffff'), MAXI);
const warnT = label('!', null, '#ff5a4e', 128, 128, 120), machines = new Map(), D = new T.Object3D(), K = new T.Color();
const setI = (m, x, y, z, rx, ry, sx, sy, sz, c) => { if (m.count >= m.instanceMatrix.count) return; D.position.set(x, y, z); D.rotation.set(rx, ry, 0, 'YXZ'); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(m.count, D.matrix); m.setColorAt(m.count++, K.set(c)); };
const joins = (i, s) => { // zeichnet Rohrarme nur dorthin, wo wirklich ein Anschluss ist
  const x = i % N + DIRS[s][0], z = (i / N | 0) + DIRS[s][1]; if (isOffice(x, z)) return true;
  const b = layout.get(idx(x, z)); if (!b) return false; if (b.t === 'pipe' || b.t === 'pump') return true; if (b.t === 'belt') return false;
  const side = (s + 2) % 4; return side === (b.d + 2) % 4 || (b.t !== 'bottle' && side === b.d);
};
let beltRun = [];
function drawLayout(l) {
  layout = new Map(l.map(([i, t, d, q, v, s, cap]) => [i, { i, t, d, q, v, s, cap }]));
  for (const m of [hubs, arms, belts, strap, chev, legs]) m.count = 0; beltRun = [];
  for (const [i, o] of deco) o.visible = !layout.has(i);
  for (const [i, m] of machines) { const b = layout.get(i); if (!b || b.t !== m.t) { scene.remove(m.g); machines.delete(i); } }
  for (const b of layout.values()) {
    const X = (b.i % N) * C + 1, Z = (b.i / N | 0) * C + 1, y = H[b.i];
    if (b.t === 'pipe') {
      const c = waterColor(b.q > .001 ? b.v : 0); setI(hubs, X, y + .45, Z, 0, 0, 1, 1, 1, c);
      for (let s = 0; s < 4; s++) if (joins(b.i, s)) {
        const [dx, dz] = DIRS[s]; setI(arms, X + dx * .5, y + .45, Z + dz * .5, Math.PI / 2, dx ? Math.PI / 2 : 0, 1, 1, 1, c);
        const nx = b.i % N + dx, nz = (b.i / N | 0) + dz, h2 = H[idx(nx, nz)]; if (h2 < y - .1) setI(arms, X + dx, (y + h2) / 2 + .45, Z + dz, 0, 0, 1.15, y - h2 + .4, 1.15, c);
      }
    } else if (b.t === 'belt') {
      const [dx, dz] = DIRS[b.d], ry = -b.d * Math.PI / 2; setI(belts, X, y + .5, Z, 0, ry, 1, 1, 1, b.s === 'end' ? '#c9877f' : '#ffffff'); setI(strap, X, y + .52, Z, 0, ry, 1, 1, 1, '#ffffff'); setI(chev, X, y + .62, Z, 0, ry, 1, 1, 1, '#ffc933'); setI(legs, X, y + .2, Z, 0, ry, 1, 1, 1, '#ffffff');
      if (b.q > .001) beltRun.push({ X, Z, y, dx, dz, y2: isOffice(b.i % N + dx, (b.i / N | 0) + dz) ? y : H[idx(b.i % N + dx, (b.i / N | 0) + dz)], c: waterColor(b.v / VALUE.bottle) });
    } else {
      let m = machines.get(b.i);
      if (!m) { m = { t: b.t, g: bake(MAKE[b.t]()), warn: new T.Sprite(new T.SpriteMaterial({ map: warnT })) }; m.warn.position.y = 3.9; m.g.add(m.warn); m.g.position.set(X, y, Z); m.g.scale.setScalar(.1); scene.add(m.g); machines.set(b.i, m); }
      m.g.rotation.y = -b.d * Math.PI / 2; m.b = b; m.warn.visible = !['ok', 'full', 'slow'].includes(b.s);
    }
  }
  for (const m of [hubs, arms, belts, strap, chev, legs]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
const STATE = { ok: 'Läuft', full: 'Voll ausgelastet', slow: 'Läuft gebremst, dahinter ist zu wenig Platz', dry: 'Trocken. Bau sie näher ans Wasser', nopipe: 'Kein Abfluss. Leg ein Rohr zum Wasserbüro', blocked: 'Staut sich. Das Wasser kommt nirgends an', pipecap: 'Rohrnetz ist voll. Bau ein zweites Netz oder dickere Rohre', nobelt: 'Kein Band bis zum Wasserbüro', noinput: 'Es kommt kein Wasser an', dirty: 'Das Wasser muss vorher durch einen Filter', end: 'Endet im Nichts. Muss bis zum Wasserbüro führen' };

// ---------- Mitspieler
const avatars = new Map(), SHIRT = ['#ff5a4e', '#ffc933', '#3fa65a', '#9a5cb0', '#ff9db0', '#12a5b8', '#ffffff', '#f08a24'];
function avatar(id, name) {
  const s = mat(SHIRT[id % 8]), skin = mat('#e9b48a'), g = group(cyl(.3, .36, .8, s, 0, .85), ball(.3, skin, 0, 1.5), cyl(.52, .52, .05, M.yellow, 0, 1.68), cyl(.26, .3, .22, M.yellow, 0, 1.8), box(.16, .5, .2, skin, -.16, .25), box(.16, .5, .2, skin, .16, .25));
  const st = cyl(.05, .05, .9, M.coral, .1, 1.3, -.55); st.rotation.x = -1; const tag = new T.Sprite(new T.SpriteMaterial({ map: label(name, null, '#ffffff'), depthTest: false })); tag.scale.set(2, .5, 1); tag.position.y = 2.4; g.add(st, tag); scene.add(g);
  return { g, st, to: null, name };
}
function syncPeers(list) {
  peers = list; const seen = new Set();
  for (const [id, name, x, y, z, r, tool, drink] of list) { if (id === me) { if (tool !== myTool) { myTool = tool; holdTool(); } continue; } seen.add(id); let a = avatars.get(id); if (!a) { avatars.set(id, a = avatar(id, name)); a.g.position.set(x, y, z); } a.to = { x, y, z, r, tool, drink }; }
  for (const [id, a] of avatars) if (!seen.has(id)) { scene.remove(a.g); avatars.delete(id); }
}

// ---------- Werkzeug in der Hand
const hand = new T.Group(); cam.add(hand);
function holdTool() {
  hand.clear(); const c = [[M.coral, .016], [M.pink, .022], [M.yellow, .04], [M.leaf, .05], [M.coral, .08], [M.steel, .13], [M.ink, .1]][myTool], g = group();
  const n = 9; for (let i = 0; i < n; i++) g.add(cyl(c[1], c[1], .13, i % 2 ? M.white : c[0], 0, i * .13 - .9, 0, 10)); const bend = cyl(c[1], c[1], .25, c[0], 0, .3, .1, 10); bend.rotation.x = 1; g.add(bend);
  if (myTool === 6) { const t = new T.Mesh(new T.TorusGeometry(.2, .05, 8, 20), M.coral); t.position.y = -1; g.add(t, ball(.15, new T.MeshBasicMaterial({ color: '#000' }), 0, -1, 0)); }
  g.traverse(o => { o.castShadow = false; }); g.position.set(.3, -.28, -.55); g.rotation.set(1.05, .25, .1); hand.add(g);
}
holdTool();
const drops = inst(new T.IcosahedronGeometry(.045, 0), mat('#4fdcef', { roughness: .2 }), 60); drops.castShadow = false;

// ---------- Verbindung: Server oder Solo im selben Code
let send = () => {}, solo = null;
const handle = m => {
  if (m.k === 'hi') { me = m.id; myTool = m.tool; S = m.s; holdTool(); drawLayout(m.l); hud(); if (m.away) toast(`Während du weg warst: ${fmt(m.away.litres)} Liter weg, ${euro(m.away.money)} verdient`, 0, 9000); }
  else if (m.k === 's') { S = m.s; if (m.p) syncPeers(m.p); }
  else if (m.k === 'l') drawLayout(m.l);
  else if (m.k === 'no') toast(m.t, 1);
  else if (m.k === 'e') for (const e of m.e) { if (e.k === 'done') finish(); else if (e.k === 'join') toast(e.who + ' ist da'); else { toast(`${ONLINE ? e.who + ': ' : ''}${e.n}`); ding(); } }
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
  let save = null; if (!fresh) try { save = JSON.parse(mem.get('ozean-solo')); } catch {}
  let w; try { w = new World(save); } catch { w = new World(); }
  w.players.set('ich', { x: P.x, z: P.z, drink: false }); if (w.dirty) w.solve(); let v = w.version;
  send = m => { const e = w.act('ich', m, 'Du'); if (e) handle({ k: 'no', t: e }); };
  solo = { w, last: performance.now(), step() { const n = performance.now(), dt = (n - this.last) / 1000; if (dt < .1) return; this.last = n; if (dt > 5) { w.last = Date.now() - dt * 1000; w.catchUp(Date.now()); } else w.tick(dt); if (w.dirty) w.solve(); if (w.version !== v) { v = w.version; handle({ k: 'l', l: w.layout() }); } if (w.events.length) handle({ k: 'e', e: w.events.splice(0) }); if (w.tool('ich') !== myTool) { myTool = w.tool('ich'); holdTool(); } handle({ k: 's', s: w.state() }); } };
  handle({ k: 'hi', id: 0, tool: w.tool('ich'), s: w.state(), l: w.layout(), away: w.away });
}
const saveSolo = () => solo && mem.set('ozean-solo', JSON.stringify(solo.w.save()));
setInterval(saveSolo, 4000); addEventListener('pagehide', saveSolo);

// ---------- Ton
let ac, slurp, mute = mem.get('ozean-stumm') === '1';
function audio() { if (ac) return; try { ac = new AudioContext(); } catch { return; } const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i / 900 + Math.sin(i / 5000) * 4)); const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3; slurp = ac.createGain(); slurp.gain.value = 0; s.connect(f).connect(slurp).connect(ac.destination); s.start(); }
function ding() { if (!ac || mute) return; [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .08; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .26); }); }

// ---------- Oberfläche
const SLOTS = [['drink'], ['pipe'], ['pump'], ['filter'], ['desal'], ['bottle'], ['belt'], ['remove']]; let slot = 0, rot = 0;
SLOTS.forEach((s, i) => { const d = el('div', 'slot'); d.append(el('i', '', i + 1), el('b'), el('span')); $('bar').append(d); s.push(d); });
SHELF_LEFT.slice(0, 5).forEach(l => { const i = el('i'); i.style.bottom = l / TOTAL * 100 + '%'; $('marks').append(i); });
const counts = () => { const c = {}; for (const b of layout.values()) c[b.t] = (c[b.t] || 0) + 1; return c; };
const price = (t, c) => Math.round(BUILD[t].cost * BUILD[t].grow ** (BUILD[t].grow > 1 ? c[t] || 0 : 0));
const upCost = k => S.up[k] < UP[k].max ? Math.round(UP[k].base * UP[k].grow ** S.up[k]) : Infinity;
function toast(t, bad, ms = 2600) { const same = [...$('toast').children].find(e => e.textContent === t); if (same) return; const d = el('div', bad ? 'bad' : '', t); $('toast').append(d); while ($('toast').children.length > 4) $('toast').firstChild.remove(); setTimeout(() => d.remove(), ms); }
const text = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function goal(c) {
  if (S.done) return 'Der Ozean ist leer.';
  if (S.earned < 4) return 'Geh ans Wasser, schau es an und halte die Maustaste gedrückt.';
  if (myTool < 1) return 'Drück E und kauf dir für 15 € einen besseren Strohhalm.';
  if (S.earned < BUILD.pump.need) return 'Trink weiter. Ab 40 € verdient gibt es Pumpen.';
  if (!c.pump) return 'Drück 3 und stell eine Pumpe ans Ufer, möglichst nah am Wasserbüro.';
  if (!S.litres) return 'Drück 2 und zieh mit gedrückter Maustaste ein Rohr von der Pumpe zum Wasserbüro.';
  if ([...layout.values()].some(b => b.s === 'dry')) return 'Eine Pumpe sitzt auf dem Trockenen. Drück 8 und reiß sie ab, das Geld gibt es zurück. Dann bau sie tiefer wieder auf.';
  if (S.earned > BUILD.filter.need && !c.filter) return 'Ein Filter verdreifacht den Literpreis. Setz ihn zwischen Pumpe und Wasserbüro, der Pfeil zeigt zum Büro.';
  if (S.earned > BUILD.desal.need && !c.desal) return 'Entsalztes Wasser bringt 8 € pro Liter. Der Entsalzer braucht gefiltertes Wasser.';
  if (S.earned > BUILD.bottle.need && !c.bottle) return 'Abgefüllt ist Wasser dreimal so viel wert. Der Abfüller braucht ein Fließband bis zum Wasserbüro.';
  return '';
}
function hud() {
  if (!S) return; const c = counts();
  text($('money'), euro(S.money)); text($('income'), `${fmt(S.cash + S.hand * UP.price.f ** S.up.price, 1)} € pro Sekunde`);
  const pct = S.left / TOTAL * 100; $('seafill').style.height = pct + '%'; text($('seapct'), (S.done ? 0 : pct > 99.99 && pct < 100 ? pct : pct).toLocaleString('de-DE', { minimumFractionDigits: pct > 99 ? 4 : 2, maximumFractionDigits: pct > 99 ? 4 : 2 }) + ' %');
  text($('level'), `Pegel ${(S.level > -.00005 ? 0 : S.level * 100).toLocaleString('de-DE', { maximumFractionDigits: S.level > -.1 ? 2 : 0 })} cm`); text($('goal'), goal(c));
  text($('crew'), ONLINE ? `${peers.length} von 16 da: ${peers.map(p => p[1]).join(', ')}` : '');
  SLOTS.forEach(([t, d], i) => { const b = BUILD[t], lock = b && S.earned < b.need; d.className = 'slot' + (i === slot ? ' on' : '') + (lock ? ' lock' : '') + (b && !lock && S.money < price(t, c) ? ' poor' : ''); text(d.children[1], b ? b.name : t === 'drink' ? 'Trinken' : 'Abreißen'); text(d.children[2], b ? lock ? 'ab ' + euro(b.need) : euro(price(t, c)) : t === 'drink' ? fmt(TOOLS[myTool].rate, 1) + ' L/s' : 'Geld zurück'); });
  if (!$('shop').hidden) shop();
}
const rows = {};
function row(parent, k, act) { if (rows[k]) return rows[k]; const d = el('div', 'buy'), n = el('b'), i = el('p'), b = el('button'); b.onclick = act; d.append(n, b, i); parent.append(d); return rows[k] = { n, i, b, d }; }
function shop() {
  text($('shopmoney'), euro(S.money)); const t = TOOLS[myTool + 1], r = row($('mine'), 'tool', () => send({ a: 'tool' }));
  text(r.n, t ? t.name : TOOLS[myTool].name); text(r.i, t ? `Trinkt ${fmt(t.rate, 1)} statt ${fmt(TOOLS[myTool].rate, 1)} Liter pro Sekunde` : 'Mehr passt nicht in den Mund.'); text(r.b, t ? euro(t.cost) : 'Hast du'); r.b.disabled = !t || S.money < t.cost;
  for (const k in UP) { const u = UP[k], q = row($('ours'), k, () => send({ a: 'up', id: k })), c = upCost(k), lock = S.earned < u.need; text(q.n, `${u.name}, Stufe ${S.up[k]}`); text(q.i, lock ? `Ab ${euro(u.need)} insgesamt verdient` : u.info); text(q.b, c === Infinity ? 'Fertig' : euro(c)); q.b.disabled = lock || S.money < c; }
}
function openShop(on) { $('shop').hidden = !on; if (on) { shop(); document.exitPointerLock?.(); } else lock(); }
$('close').onclick = () => openShop(false);
$('invite').hidden = !ONLINE; $('invite').onclick = async () => { try { await navigator.clipboard.writeText(location.href); text($('invite'), 'Kopiert. Schick ihn deinen Freunden'); } catch { text($('invite'), location.href); } };
$('reset').hidden = ONLINE; let sure = 0; $('reset').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); text($('reset'), 'Wirklich? Alles ist weg. Nochmal klicken'); setTimeout(() => text($('reset'), 'Neuen Ozean anfangen'), 4000); return; } sure = 0; startSolo(true); home(); openShop(false); };
function finish() { $('endtext').textContent = `${fmt(TOTAL)} Liter, ausgetrunken in ${Math.round(S.time / 60)} Minuten. Ganz unten liegt ein Stöpsel. Das hätte auch schneller gehen können.`; $('end').hidden = false; document.exitPointerLock?.(); }
$('endok').onclick = () => { $('end').hidden = true; lock(); };

// ---------- Eingabe
const key = {}; let down = false, locked = false, freeLook = false, dragR = false, lastCell = null;
function lock() { if (freeLook) { $('resume').hidden = true; return; } try { const p = $('view').requestPointerLock(); p?.catch?.(() => setTimeout(() => { if (!locked) fallback(); }, 200)); } catch { fallback(); } }
function fallback() { if (freeLook) return; freeLook = true; $('resume').hidden = true; toast('Umsehen: rechte Maustaste ziehen oder Pfeiltasten', 0, 7000); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('view'); down = false; $('resume').hidden = locked || freeLook || !playing || !$('shop').hidden || !$('end').hidden; });
document.addEventListener('pointerlockerror', fallback);
$('resume').onclick = lock;
addEventListener('mousemove', e => { if (!playing || !(locked || (freeLook && dragR))) return; const mx = Math.max(-150, Math.min(150, e.movementX)), my = Math.max(-150, Math.min(150, e.movementY)); P.yaw -= mx * .0023; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - my * .0023)); });
$('view').addEventListener('mousedown', e => { if (!playing) return; if (e.button === 2) { dragR = true; return; } if (e.button) return; if (!locked && !freeLook) { lock(); return; } down = true; lastCell = null; });
addEventListener('mouseup', e => { if (e.button === 2) dragR = false; else { down = false; lastCell = null; } }); addEventListener('contextmenu', e => playing && e.preventDefault());
addEventListener('wheel', e => { if (playing && $('shop').hidden) pickSlot((slot + Math.sign(e.deltaY) + 8) % 8); }, { passive: true });
function pickSlot(i) { slot = i; down = false; hud(); }
const home = () => Object.assign(P, { x: SPAWN.x, z: SPAWN.z, y: LAND, vy: 0, yaw: 0 });
addEventListener('keydown', e => {
  if (!playing || e.target.tagName === 'INPUT') return; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; key[e.code] = true;
  if (/^Digit[1-8]$/.test(e.code)) pickSlot(+e.code[5] - 1);
  if (e.code === 'KeyE') openShop($('shop').hidden); if (e.code === 'KeyH') home();
  if (e.code === 'KeyM') { mute = !mute; mem.set('ozean-stumm', mute ? '1' : '0'); toast(mute ? 'Ton aus' : 'Ton an'); }
  if (e.code === 'KeyR') { const b = aim.cell && layout.get(aim.i); if (b && b.t !== 'pipe' && b.t !== 'pump') send({ a: 'turn', x: aim.x, z: aim.z }); else rot = (rot + 1) % 4; }
});
addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; down = false; });
$('go').onsubmit = e => { e.preventDefault(); const name = $('name').value.trim() || 'Gast'; mem.set('ozean-name', name); audio(); $('start').hidden = true; $('hud').hidden = false; playing = true; ONLINE ? connect(name) : startSolo(); lock(); };
$('name').value = mem.get('ozean-name') || ''; $('mode').textContent = ONLINE ? 'Wer diesen Link öffnet, landet in derselben Welt.' : matchMedia('(pointer:coarse)').matches ? 'Bitte am Computer spielen, am Handy fehlt noch die Steuerung.' : 'Solo-Version. Dein Stand wird in diesem Browser gespeichert.';
window.claude?.hot?.snapshot?.(() => { saveSolo(); return {}; });

// ---------- Zielen und Bauen
const aim = { cell: false, water: false }, dir = new T.Vector3();
const ghost = group(box(1.96, .08, 1.96, new T.MeshBasicMaterial({ transparent: true, opacity: .6 }), 0, .06), arrow(M.coral, .5)); ghost.children[0].castShadow = false; ghost.visible = false; scene.add(ghost);
function look() {
  cam.getWorldDirection(dir); aim.cell = aim.water = false; const o = cam.position;
  for (let t = .3; t < 16; t += .08) {
    const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t, cx = x / C | 0, cz = z / C | 0; if (x < 0 || z < 0 || cx >= N || cz >= N) return;
    const i = idx(cx, cz), b = layout.get(i), h = H[i] + (b ? b.t === 'pipe' || b.t === 'belt' ? .6 : 2 : 0);
    if (!aim.water && H[i] < S.level && y < S.level && o.y > S.level) { aim.water = t < 9; aim.wx = x; aim.wz = z; if (!aim.water || slot === 0) return; }
    if (y < h) { Object.assign(aim, { cell: true, i, x: cx, z: cz }); return; }
  }
}
const facing = () => (((Math.round(-P.yaw / (Math.PI / 2)) % 4) + 4) + rot) % 4;
const why = t => { const i = aim.i; if (S.earned < BUILD[t].need) return 1; if (isOffice(aim.x, aim.z) || layout.has(i) || H[i] < S.level - .02 || H[i] > LAND + .1 || (t === 'pump' && !nearWater(aim.x, aim.z, 3))) return 1; return S.money < price(t, counts()) ? 1 : 0; };
const nearWater = (x = P.x / C | 0, z = P.z / C | 0, r = 2) => { for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const X = x + a, Z = z + c; if (a * a + c * c <= r * r + 1 && X >= 0 && Z >= 0 && X < N && Z < N && H[idx(X, Z)] < S.level - .02) return true; } return false; };
let drinking = false;
function interact() {
  const t = SLOTS[slot][0], b = aim.cell ? layout.get(aim.i) : null; drinking = false;
  ghost.visible = !!(aim.cell && BUILD[t] && !(b && b.t !== t && !down)) && !b;
  if (ghost.visible) { ghost.position.set(aim.x * C + 1, H[aim.i], aim.z * C + 1); ghost.rotation.y = -facing() * Math.PI / 2; ghost.children[0].material.color.set(why(t) ? '#ff3b2e' : '#35e07a'); ghost.children[1].visible = t !== 'pipe' && t !== 'pump'; }
  if (down && $('shop').hidden) {
    if (t === 'drink') { if (!aim.water) toast('Schau aufs Wasser', 1, 900); else if (!nearWater()) toast('Geh näher ans Wasser', 1, 900); else drinking = true; }
    else if (aim.cell && lastCell !== aim.i) {
      const drag = lastCell != null; const px = lastCell % N, pz = lastCell / N | 0;
      if (t === 'remove') { if (b) send({ a: 'remove', x: aim.x, z: aim.z }); else if (!drag) toast('Hier steht nichts', 1, 900); lastCell = aim.i; }
      else if (!drag || t === 'pipe' || t === 'belt') {
        let d = facing(); if (drag && t === 'belt') { const s = DIRS.findIndex(([x, z]) => px + x === aim.x && pz + z === aim.z); if (s >= 0) { d = s; send({ a: 'turn', x: px, z: pz, d: s }); } }
        if (!b) send({ a: 'build', t, x: aim.x, z: aim.z, d }); lastCell = aim.i;
      }
    }
  }
  const inf = $('info');
  if (b) { const key = [b.i, b.t, b.s, b.q, b.v].join(); inf.hidden = false; if (inf.dataset.k !== key) { inf.dataset.k = key; const bad = !['ok', 'full'].includes(b.s); inf.replaceChildren(el('b', '', BUILD[b.t].name), el('div', '', `${fmt(b.q, 1)} von ${fmt(b.cap, 1)} Liter pro Sekunde`)); if (b.q > .001) inf.append(el('div', '', `Wert: ${fmt(b.v, 1)} € pro Liter`)); inf.append(el('div', bad ? 'bad' : '', STATE[b.s])); } } else { inf.hidden = true; }
}

// ---------- Laufen, Schwimmen, Springen
const solid = (x, z) => { const cx = x / C | 0, cz = z / C | 0; if (x < 1 || z < 1 || cx >= N || cz >= N) return 99; if (isOffice(cx, cz)) return LAND + 5; const i = idx(cx, cz), b = layout.get(i); if (b && b.t !== 'pipe' && b.t !== 'belt' && i !== idx(P.x / C | 0, P.z / C | 0)) return H[i] + 2; return H[i]; };
function move(dt) {
  const f = (key.KeyW ? 1 : 0) - (key.KeyS ? 1 : 0), s = (key.KeyD ? 1 : 0) - (key.KeyA ? 1 : 0), l = Math.hypot(f, s) || 1;
  P.yaw += ((key.ArrowLeft ? 1 : 0) - (key.ArrowRight ? 1 : 0)) * dt * 2; P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch + ((key.ArrowUp ? 1 : 0) - (key.ArrowDown ? 1 : 0)) * dt * 1.5));
  const sp = (P.swim ? 4.5 : key.ShiftLeft ? 12 : 7.5) * dt / l, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), dx = (-sy * f + cy * s) * sp, dz = (-cy * f - sy * s) * sp, step = P.swim ? 2.3 : 1.65, r = .35;
  const free = (x, z) => [[r, r], [r, -r], [-r, r], [-r, -r]].every(([a, b]) => solid(x + a, z + b) <= P.y + step);
  const stuck = !free(P.x, P.z); if (stuck || free(P.x + dx, P.z)) P.x = Math.max(2, Math.min(N * C - 2, P.x + dx)); if (stuck || free(P.x, P.z + dz)) P.z = Math.max(2, Math.min(N * C - 2, P.z + dz));
  let g = H[idx(P.x / C | 0, P.z / C | 0)]; const top = S.level - 1.15; P.swim = g < top && P.y <= top + .1;
  if (P.swim) { P.vy = 0; P.y += (top - P.y) * Math.min(1, dt * 6); if (key.Space) P.vy = 3.5, P.y += .11; }
  else { if (key.Space && P.ground) { P.vy = 7; P.ground = false; } P.vy -= 20 * dt; P.y += P.vy * dt; if (P.y <= g) { P.y = P.ground || g - P.y < .4 ? g : Math.min(g, P.y + dt * 14); P.vy = 0; P.ground = true; } else if (P.y > g + .05) P.ground = false; }
}
let eye = P.y, last = performance.now(), tHud = 0, tPos = 0, T0 = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; T0 += dt;
  solo?.step(); const level = S ? S.level : 0;
  if (playing && S) { if ($('shop').hidden && $('end').hidden) move(dt); eye += (P.y - eye) * Math.min(1, dt * 14); cam.position.set(P.x, eye + 1.62, P.z); cam.rotation.set(P.pitch, P.yaw, 0); look(); interact(); }
  else { cam.position.set(76 + Math.sin(T0 * .1) * 2, 6, 157); cam.rotation.set(-.13, -.12 + Math.sin(T0 * .07) * .04, 0); }
  hand.visible = playing && slot === 0; hand.position.y = (drinking ? Math.sin(T0 * 22) * .012 : Math.sin(T0 * 2) * .006); hand.rotation.x = drinking ? -.12 : 0;
  drops.count = 0; if (drinking) { const dz0 = .5 + myTool * .4; for (let i = 0; i < 22; i++) { const q = (T0 * 1.6 + i / 22) % 1; setI(drops, aim.wx + (cam.position.x + dir.x * .5 - aim.wx) * q + Math.sin(i * 9) * .12 * (1 - q), level + (cam.position.y - .35 - level) * q, aim.wz + (cam.position.z + dir.z * .5 - aim.wz) * q + Math.cos(i * 7) * .12 * (1 - q), 0, 0, dz0, dz0, dz0, '#ffffff'); } drops.instanceMatrix.needsUpdate = drops.instanceColor.needsUpdate = true; }
  if (slurp) slurp.gain.value += ((drinking && !mute ? .12 : 0) - slurp.gain.value) * .2;
  sea.visible = !S?.done; sea.position.y += (level - sea.position.y) * Math.min(1, dt * 4); const a = seaG.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, wave(a.getX(i), a.getZ(i), T0)); a.needsUpdate = true;
  shore(level); foam.visible = sea.visible; foam.position.y = sea.position.y + .06 + Math.sin(T0 * 1.4) * .035; foam.material.opacity = .62 + Math.sin(T0 * 1.4) * .15;
  for (const f of float) { const w = sea.visible && sea.position.y > f.g + .1, y = w ? sea.position.y + wave(f.x - 80, f.z - 72, T0) : f.g + .3; f.o.position.set(f.x + (w ? Math.sin(T0 * .2 + f.p) * .6 : 0), y, f.z + (w ? Math.cos(T0 * .17 + f.p) * .6 : 0)); if (w) { f.o.rotation.x = Math.sin(T0 * 1.1 + f.p) * .09; f.o.rotation.z = Math.cos(T0 * .9 + f.p) * .09; } }
  sky.rotation.y = T0 * .004; for (const g of gulls) { const a = T0 * (.16 + g.i * .03) + g.i * 2; g.g.position.set(80 + Math.cos(a) * (26 + g.i * 9), 13 + g.i * 3 + Math.sin(T0 + g.i), 96 + Math.sin(a) * (26 + g.i * 6)); g.g.rotation.y = -a + Math.PI; g.L.rotation.z = -Math.sin(T0 * 6 + g.i) * .45; g.Q.rotation.z = -g.L.rotation.z; }
  $('under').style.opacity = playing && cam.position.y < level && sea.visible ? .55 : 0;
  for (const m of machines.values()) { const k = m.g.scale.x; if (k < 1) m.g.scale.setScalar(Math.min(1, k + dt * 5)); if (m.g.userData.spin && m.b.q > 0) { m.g.userData.spin.rotation.x += dt * 7; m.g.userData.sail.rotation.z += dt * 4; } m.warn.position.y = 3.9 + Math.sin(T0 * 4) * .15; }
  crates.count = 0; const q = T0 * .9 % 1; for (const b of beltRun) setI(crates, b.X + b.dx * C * q, b.y + (b.y2 - b.y) * q + .84, b.Z + b.dz * C * q, 0, 0, 1, 1, 1, b.c); if (beltRun.length) crates.instanceMatrix.needsUpdate = crates.instanceColor.needsUpdate = true;
  for (const v of avatars.values()) if (v.to) { v.g.position.lerp(v.to, Math.min(1, dt * 10)); v.g.rotation.y = v.to.r; v.st.scale.setScalar(1 + v.to.tool * .35); v.g.children[1].position.y = 1.5 + (v.to.drink ? Math.sin(T0 * 20) * .03 : 0); }
  sun.target.position.set(P.x, P.y, P.z); sun.position.set(P.x + 34, P.y + 62, P.z + 26);
  if (playing && S && now - tHud > 120) { tHud = now; hud(); } if (playing && now - tPos > 100) { tPos = now; send({ a: 'pos', x: P.x, y: P.y, z: P.z, r: P.yaw, d: drinking }); }
  R.render(scene, cam);
}
const size = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
requestAnimationFrame(frame);
window.__ozean = { P, aim, get S() { return S; }, get layout() { return layout; }, get solo() { return solo; }, send: m => send(m), slot: pickSlot, press: v => { down = v; lastCell = null; }, draw: () => R.info.render };
