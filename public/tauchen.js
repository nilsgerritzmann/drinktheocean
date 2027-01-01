// Unter Wasser: Schwebeteilchen und Luftblasen um den Taucher, Blasen über den Köpfen tauchender Mitspieler
import * as T from 'three';
import { LOW } from './stil.js';
const N = LOW ? 40 : 90, B = LOW ? 24 : 60, mk = (n, c, o, d) => { const m = new T.InstancedMesh(new T.IcosahedronGeometry(1, d), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }), n); m.frustumCulled = false; m.count = 0; m.renderOrder = 3; return m; };
const dust = mk(N, '#d8fff4', .35, 0), air = mk(B, '#dffaff', .42, 1), D = new T.Object3D(), a = new T.Vector3(), b = new T.Vector3(), q = new T.Vector3(), h = (i, k) => (Math.sin(i * 127.1 + k * 311.7) * 43758.5453 % 1 + 1) % 1;
export const murk = [dust, air];
// heads: Münder unter Wasser [Ort, Richtung nach oben, wie tief]; der erste ist der eigene, wenn own gesetzt ist
export function drift(cam, up, t, wet, heads) {
  dust.visible = wet; air.visible = heads.length > 0; dust.count = air.count = 0;
  if (wet) for (let i = 0; i < N; i++) { const S = 9, w = (x, c) => ((x - c) % S + S * 1.5) % S - S / 2; q.set(w(h(i, 1) * S + Math.sin(t * .2 + i) * .4, cam.position.x), w(h(i, 2) * S + t * .06, cam.position.y), w(h(i, 3) * S + Math.cos(t * .17 + i) * .4, cam.position.z)); D.position.copy(cam.position).add(q); D.scale.setScalar(.006 + h(i, 4) * .012); D.updateMatrix(); dust.setMatrixAt(dust.count++, D.matrix); }
  const per = heads.length ? Math.min(14, B / heads.length | 0) : 0; for (const [p, u, deep] of heads) { a.set(u.z, u.x, u.y).cross(u).normalize(); b.crossVectors(u, a); for (let i = 0; i < per; i++) { const k = (t * (.32 + h(i, 5) * .12) + h(i, 6)) % 1, rise = Math.min(deep, k * 3.4), s = (.012 + h(i, 7) * .03) * (1 + k); if (rise >= deep || Math.sin(t * .9 + i * .25) < -.3) continue; D.position.copy(p).addScaledVector(u, rise).addScaledVector(a, Math.sin(t * 5 + i * 2) * .07 * (k + .3) + (h(i, 8) - .5) * .3).addScaledVector(b, Math.cos(t * 4 + i) * .07 + (h(i, 9) - .5) * .3); D.scale.set(s, s * .8, s); D.updateMatrix(); air.setMatrixAt(air.count++, D.matrix); } }
  dust.instanceMatrix.needsUpdate = air.instanceMatrix.needsUpdate = true;
}
