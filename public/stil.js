// Treibgut-Baukasten: eine gemalte Oberfläche für alles, runde Bretter, Seile, Fässer. Aus diesen Teilen sind alle Modelle gebaut.
// Neues Modell: Teile mit box, cyl, ball, ring, rope, turned in eine group legen und mit bake() zu einem einzigen Netz backen.
import * as T from 'three';
export const LOW = matchMedia('(pointer:coarse)').matches; // Handy: einfachere Oberflächen und weniger Ecken
export const detail = { hi: true }; // false: gleiche Modelle mit wenig Ecken, für die Ferne
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const canvas = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = LOW ? 2 : 6; return t; };
export { canvas };

// ---------- Ein Bild für alle Oberflächen: Streifen mit Holz, glatt, Seil, Rost und Strohgeflecht. Die Farbe kommt aus den Ecken.
const STRIP = { wood: [.01, .44], rope: [.565, .665], rust: [.71, .83], weave: [.87, .985] };
const atlas = canvas(1024, 1024, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const clip = (a, b, f) => { g.save(); g.beginPath(); g.rect(a * w, 0, (b - a) * w, h); g.clip(); g.translate(a * w, 0); f((b - a) * w); g.restore(); };
  clip(0, .455, W => { g.fillStyle = '#efe5d8'; g.fillRect(0, 0, W, h); for (let i = 0; i < 150; i++) { const x = rnd() * W, d = rnd(); g.strokeStyle = d < .55 ? `rgba(92,58,32,${.08 + rnd() * .22})` : `rgba(255,252,240,${.15 + rnd() * .35})`; g.lineWidth = 2 + rnd() * 9; g.beginPath(); g.moveTo(x, -10); g.bezierCurveTo(x + rnd() * 30 - 15, h * .3, x + rnd() * 30 - 15, h * .7, x, h + 10); g.stroke(); } for (let i = 0; i < 16; i++) { g.strokeStyle = 'rgba(60,34,18,.5)'; g.lineWidth = 2; const x = rnd() * W, y = rnd() * h * .8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 8 - 4, y + 60 + rnd() * 120); g.stroke(); } });
  clip(.55, .69, W => { g.strokeStyle = '#a98a55'; g.lineWidth = 15; for (let y = -128; y < h + 128; y += 64) { g.beginPath(); g.moveTo(-5, y); g.lineTo(W + 5, y + 64); g.stroke(); } });
  clip(.69, .85, W => { for (let i = 0; i < 90; i++) { g.globalAlpha = .1 + rnd() * .15; g.fillStyle = rnd() < .5 ? '#fff' : '#456'; g.fillRect(rnd() * W, rnd() * h, 2 + rnd() * 50, 1 + rnd() * 3); } for (let i = 0; i < 40; i++) { const x = rnd() * W, y = rnd() * h; g.globalAlpha = .6; g.fillStyle = ['#b0673c', '#8f4f31', '#cf8a52'][i % 3]; g.beginPath(); g.ellipse(x, y, 3 + rnd() * 10, 4 + rnd() * 12, 0, 0, 7); g.fill(); g.globalAlpha = .25; g.fillRect(x - 1, y, 3, 20 + rnd() * 70); } g.globalAlpha = 1; });
  clip(.85, 1, W => { for (let y = 0; y < 32; y++) for (let x = 0; x < 5; x++) { g.fillStyle = (x + y) % 2 ? '#d8b878' : '#fff3d2'; g.fillRect(x * W / 5 + 1, y * 32 + 2, W / 5 - 2, 28); } });
}); atlas.wrapT = T.RepeatWrapping;
// Metall spiegelt den Himmel, Lack glänzt: jedes Teil bringt Metallanteil und Rauheit als Eckenwert mit (shine). Rost und Kratzer aus dem Bild bleiben matt
const gloss = s => { s.vertexShader = 'attribute vec2 shine;varying vec2 vShine;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine=shine;'); s.fragmentShader = 'varying vec2 vShine;float worn;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nworn=dot(sampledDiffuseColor.rgb,vec3(.33));').replace('#include <metalnessmap_fragment>', 'float clean=smoothstep(.55,.95,worn);float metalnessFactor=vShine.x*clean;if(vShine.y>0.)roughnessFactor=mix(.8,vShine.y,clean);'); };
const surface = o => LOW ? new T.MeshLambertMaterial(o) : new T.MeshStandardMaterial({ roughness: .78, ...o });
export const WIND = { value: 0 }; // Sekunden, bewegt Blätter und Wasser
const grain = LOW ? {} : { bumpMap: atlas, bumpScale: 1.6 };
export const PAINT = surface({ vertexColors: true, map: atlas, ...grain }); if (!LOW) PAINT.onBeforeCompile = gloss;
export const GLOW = surface({ vertexColors: true, map: atlas, emissive: '#5fe8ff', emissiveIntensity: .35 });
export const LEAFY = surface({ vertexColors: true, map: atlas }); // wie PAINT, wiegt sich im Wind: Stamm biegt sich, Blätter zittern
LEAFY.onBeforeCompile = s => { s.uniforms.wind = WIND; s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 float ph=instanceMatrix[3].x*.35+instanceMatrix[3].z*.27,gu=.65+.35*sin(wind*.37+ph*.3);transformed.x+=position.y*position.y*.008*gu*sin(wind*1.1+ph);transformed.z+=position.y*position.y*.005*gu*sin(wind*.9+ph*1.7);transformed.y+=length(position.xz)*.045*gu*sin(wind*2.6+ph+position.x*1.7+position.z*2.1);
#endif`); };
export const WARM = new T.MeshBasicMaterial({ color: new T.Color('#ffdf9c').multiplyScalar(LOW ? 1 : 2.2) }); // Lampen

// ---------- Farben. k sagt, welcher Streifen auf das Teil kommt
export const mat = (c, k = '', o = {}) => { const m = surface({ color: c, ...o }); m.userData.k = k; return m; };
export const WOODS = ['#c99a69', '#b07f53', '#dcb78a', '#8f6340', '#bfae97'].map(c => mat(c, 'wood')), ROPE = mat('#e8cf98', 'rope');
export const wood = k => WOODS[((k % 5) + 5) % 5];
export const M = { coral: mat('#e0543f'), red: mat('#d9644b', 'wood'), white: mat('#fff6e6'), cream: mat('#f0e0b8', 'wood'), ink: mat('#4a5254'), dark: mat('#38322e'), iron: mat('#6b7577', 'rust'), blue: mat('#4492c4', 'rust'), teal: mat('#4fb3a8', 'wood'), tealP: mat('#3f9f9a'), yellow: mat('#f2b93b'), rustY: mat('#eab04a', 'rust'), rust: mat('#b9774e', 'rust'), zinc: mat('#b4c4c4', 'rust'), wood: WOODS[1], leaf: mat('#4f8a45'), leaf2: mat('#86ad4c'), turf: mat('#8fae4f'), glass: mat('#cfeee6', '', { transparent: true, opacity: .5 }), steel: mat('#a9b8ba', 'rust'), copper: mat('#d08352', 'rust'), pink: mat('#ef8fa2'), bone: mat('#f3e6c8'), rock: mat('#a59c90'), orange: mat('#f2913a'), glow1: mat('#8ff7ff'), glow2: mat('#ffb3f4'), water: mat('#43bcd2'), skin: mat('#e2a273'), skin2: mat('#d08a62'), lip: mat('#c4685a'), hair: mat('#6b4023'), straw: mat('#f0d493', 'weave'), thatch: mat('#d9b566'), cargo: mat('#cfae7c'), cork: mat('#d0a26c') };
export const shiny = (m, metal, rough) => { m.userData.shine = [metal, rough]; return m; };
for (const [k, a, b] of [['steel', .95, .3], ['zinc', .9, .38], ['copper', 1, .27], ['iron', .75, .45], ['rust', .25, .5], ['rustY', 0, .38], ['blue', 0, .34], ['coral', 0, .4], ['red', 0, .5], ['yellow', 0, .36], ['ink', .5, .45], ['water', 0, .06]]) shiny(M[k], a, b);

// ---------- Teile
export const group = (...a) => { const g = new T.Group(); if (a.length) g.add(...a); return g; };
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const mesh = (g, m, ...p) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return at(o, ...p); };
export const size = (o, x, y = x, z = x) => { o.scale.set(x, y, z); return o; };
const few = n => detail.hi ? (LOW ? Math.max(6, Math.round(n * .7)) : n) : Math.max(5, Math.round(n * .4));
// Quader mit gebrochenen, abgewetzten Kanten (44 Dreiecke), in der Ferne ein einfacher Quader
function boxGeo(w, h, d) {
  const s = [w, h, d], L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, p = [], n = [], u = [], c = [], k0 = rnd(), half = s.map(v => v / 2), r = Math.min(.035, Math.min(w, h, d) * .28);
  const poly = (v, N, wear) => { const a = V(...v[0]), q = V(...v[1]).sub(a).cross(V(...v[2]).sub(a)); if (q.dot(V(...N)) < 0) v.reverse(); const l = Math.hypot(...N); for (let i = 1; i < v.length - 1; i++) for (const x of [v[0], v[i], v[i + 1]]) { p.push(...x); n.push(N[0] / l, N[1] / l, N[2] / l); u.push(Math.min(1, Math.abs(x[(L + 1) % 3] + x[(L + 2) % 3]) / 2.4 % 1 * .5 + k0 * .5), x[L] / 2 + k0 * 3); c.push(wear, wear, wear); } };
  const flat = !detail.hi || r < .004, pt = (sg, f) => sg.map((q, i) => q * (half[i] - (i === f || flat ? 0 : r)));
  for (let f = 0; f < 3; f++) for (const q of [-1, 1]) { const a = (f + 1) % 3, b = (f + 2) % 3, v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const g = [0, 0, 0]; g[f] = q; g[a] = x; g[b] = y; return pt(g, f); }), N = [0, 0, 0]; N[f] = q; poly(v, N, .95); }
  if (!flat) { for (let e = 0; e < 3; e++) for (const x of [-1, 1]) for (const y of [-1, 1]) { const a = (e + 1) % 3, b = (e + 2) % 3, g = z => { const q = [0, 0, 0]; q[e] = z; q[a] = x; q[b] = y; return q; }, N = [0, 0, 0]; N[a] = x; N[b] = y; poly([pt(g(-1), a), pt(g(1), a), pt(g(1), b), pt(g(-1), b)], N, 1.32); } for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) poly([0, 1, 2].map(f => pt([x, y, z], f)), [x, y, z], 1.4); }
  const g = new T.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['color', c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(a, m)); return g;
}
export const box = (w, h, d, m, ...p) => mesh(boxGeo(w, h, d), m, ...p);
export const cyl = (a, b, h, m, x = 0, y = 0, z = 0, n = 12, ...r) => mesh(new T.CylinderGeometry(a, b, h, few(n)), m, x, y, z, ...r);
export const ball = (r, m, ...p) => mesh(new T.IcosahedronGeometry(r, detail.hi ? r > .22 ? 2 : r < .08 && LOW ? 0 : 1 : r > .3 ? 1 : 0), m, ...p);
export const cone = (r, h, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, n = 6) => mesh(new T.ConeGeometry(r, h, few(n)), m, x, y, z, rx, ry, rz);
const turnUV = (g, m) => { if (m.userData.k !== 'rope') { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getY(i), a.getX(i)); } return g; }; // Maserung läuft längs
export const ring = (r, t, m, ...p) => !detail.hi && t < .05 ? group() : mesh(turnUV(new T.TorusGeometry(r, t, detail.hi ? 6 : 3, few(18)), m), m, ...p);
export const rope = (p, r = .025, m = ROPE, n = 14, s = 7) => mesh(turnUV(new T.TubeGeometry(new T.CatmullRomCurve3(p), few(n), r, detail.hi ? few(s) : 3), m), m);
export const rod = (A, B, r, m, n = 7) => { const d = B.clone().sub(A), o = cyl(r, r, d.length(), m, 0, 0, 0, n); o.position.copy(A).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; };
export const turned = (pts, m, x = 0, y = 0, z = 0, n = 16) => mesh(new T.LatheGeometry(new T.SplineCurve(pts.map(q => new T.Vector2(...q))).getPoints(few(pts.length * 3)), few(n)), m, x, y, z);
export const wrap = (r, x, y, z, h = .14, ...a) => cyl(r, r, h, ROPE, x, y, z, 10, ...a); // Seilwicklung
export const nail = (x, y, z, rx = Math.PI / 2) => detail.hi && !LOW ? cyl(.022, .022, .02, M.ink, x, y, z, 6, rx) : group();
export const shade = (o, f) => { const g = o.geometry, P = g.attributes.position, a = new Float32Array(P.count * 3), p = V(); for (let i = 0; i < P.count; i++) { const c = f(p.fromBufferAttribute(P, i), i); a.set(c.isColor ? [c.r, c.g, c.b] : [c, c, c], i * 3); } g.setAttribute('color', new T.BufferAttribute(a, 3)); return o; };
export const bend = (o, f) => { const P = o.geometry.attributes.position, v = V(); for (let i = 0; i < P.count; i++) { f(v.fromBufferAttribute(P, i)); P.setXYZ(i, v.x, v.y, v.z); } o.geometry.computeVertexNormals(); return o; };
export const planks = (w, d, y, n, h = .12, s = 0) => { const g = group(); if (!detail.hi) return group(box(w, h, d, wood(s), 0, y, 0)); for (let i = 0; i < n; i++) g.add(box(w / n - .035, h, d - ((i * 7 + s) % 3) * .05, wood(i * 3 + s), (i + .5) * w / n - w / 2, y + (i * 5 + s) % 3 * .01, ((i * 5 + s) % 3 - 1) * .025, 0, ((i * 13 + s) % 5 - 2) * .01)); return g; };
export const barrel = (m, y = 0, r = .34, h = .86) => group(shade(turned([[0, 0], [r * .9, 0], [r, h * .3], [r, h * .7], [r * .9, h], [0, h * .98]], m, 0, y, 0), v => .78 + v.y / h * .35), ...[.2, .5, .8].map(k => ring(r * (k === .5 ? 1.01 : .985), .022, M.ink, 0, y + h * k, 0, Math.PI / 2)));
export const pail = (m, r = .5, h = .8) => group(cyl(r, r * .72, h, m, 0, h / 2, 0, 18), ring(r, r * .07, M.ink, 0, h, 0, Math.PI / 2), mesh(new T.TorusGeometry(r, r * .05, 5, 14, Math.PI), M.ink, 0, h, 0, -.3), cyl(r * .9, r * .9, .03, M.water, 0, h * .95, 0, 18));

// Fasst alle festen Teile einer Gruppe zu einem Netz mit der gemeinsamen Oberfläche zusammen. Bewegliche Teile stehen in userData und bleiben eigene Gruppen.
export function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), P = [], Q = [], C = [], U = [], H = [], gone = [], mv = Object.values(g.userData);
  (function walk(o) { if (mv.includes(o)) return; if (o.isMesh && o.material.userData.k !== undefined && !o.material.transparent && !o.material.map) {
    const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); const n = q.attributes.position.count, N = q.attributes.normal.array, c = o.material.color, a = q.attributes.color?.array, uv = q.attributes.uv?.array, s = STRIP[o.material.userData.k], isRope = o.material.userData.k === 'rope';
    const sh = o.material.userData.shine || [0, 0]; for (let i = 0; i < n; i++) { H.push(sh[0], sh[1]); const k = .95 + .13 * N[i * 3 + 1]; C.push(c.r * k * (a ? a[i * 3] : 1), c.g * k * (a ? a[i * 3 + 1] : 1), c.b * k * (a ? a[i * 3 + 2] : 1)); if (!s || !uv) U.push(.5, .5); else { const x = uv[i * 2], y = uv[i * 2 + 1]; if (isRope) U.push(s[0] + Math.min(1, Math.abs(y)) * (s[1] - s[0]), x * 1.5); else U.push(s[0] + Math.min(1, Math.abs(x)) * (s[1] - s[0]), y * ({ weave: .5, rust: .3 }[o.material.userData.k] || 1)); } }
    P.push(q.attributes.position.array); Q.push(N); gone.push(o); }
    for (const c of o.children) walk(c); })(g);
  for (const o of gone) { o.geometry.dispose(); o.removeFromParent(); } const join = a => { const r = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(join(P), 3)); q.setAttribute('normal', new T.BufferAttribute(join(Q), 3)); q.setAttribute('color', new T.BufferAttribute(new Float32Array(C), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); q.setAttribute('shine', new T.BufferAttribute(new Float32Array(H), 2));
  const m = new T.Mesh(q, PAINT); m.castShadow = m.receiveShadow = true; g.add(m); return g;
}
export const geoOf = o => bake(o).children.find(c => c.material === PAINT).geometry;
