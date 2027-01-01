// Lebendige Kamera: Wippen im Schritt, Neigen zur Seite, Federn beim Landen, weiterer Blick beim Rennen. Rein optisch, Ziel und Figur bleiben, wo sie sind.
import * as T from 'three';
const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), r = new T.Vector3(), u = new T.Vector3();
let step = 0, go = 0, lean = 0, dip = 0, dipV = 0, wide = 0, float = 0, lag = 0, lagY = 0, fall = 0, air = false, t = 0;
// s: v = Tempo in m/s, side = Anteil zur Seite (-1 bis 1), run, swim, ground, vy, use, yaw und pitch = Drehung in diesem Bild
export function sway(cam, hand, dt, s, amount, fov) {
  const k = n => 1 - Math.exp(-dt * n); t += dt; const walk = s.ground && !s.swim ? Math.min(1.25, s.v / 7.5) : 0; go += (walk - go) * k(9); step += s.v * dt * (s.run ? 1.55 : 1.9);
  lean += ((s.swim ? .6 : 1) * s.side * Math.min(1, s.v / 7) - lean) * k(7); float += ((s.swim ? 1 : 0) - float) * k(3); wide += ((s.run && s.v > 2 ? 1 : 0) - wide) * k(5);
  if (air && s.ground && fall < -3) dipV += fall * .16; air = !s.ground; fall = s.vy; for (let n = 0; n < 4; n++) { dipV += (-170 * dip - 17 * dipV) * dt / 4; dip += dipV * dt / 4; } dip = Math.max(-.3, Math.min(.12, dip));
  lag += (Math.max(-.09, Math.min(.09, s.yaw * 1.1)) - lag) * k(12); lagY += (Math.max(-.07, Math.min(.07, s.pitch * 1.1)) - lagY) * k(12);
  const a = amount, sx = Math.sin(step), sy = Math.cos(step * 2), idle = Math.sin(t * 1.1) * .006;
  r.copy(X).applyQuaternion(cam.quaternion); u.set(0, 1, 0).applyQuaternion(cam.quaternion);
  cam.position.addScaledVector(r, a * go * sx * .048).addScaledVector(u, a * (go * (sy - .3) * .05 + dip + idle + float * Math.sin(t * 1.7) * .045));
  cam.quaternion.multiply(q.setFromAxisAngle(Z, a * (go * sx * .0075 - lean * .022 + float * Math.sin(t * .9) * .013))).multiply(q.setFromAxisAngle(X, a * (-go * sy * .004 + dip * .1)));
  hand.position.x = a * (go * sx * .02 - lag * .25); hand.rotation.y = a * lag; hand.rotation.z = a * (go * sx * .02 - lean * .05); hand.position.z = a * lagY * .2; hand.position.y += a * (go * Math.abs(sx) * -.022 - dip * .12);
  const f = fov + a * (wide * 8 - (s.use ? 2.5 : 0)); if (Math.abs(cam.fov - f) > .02) { cam.fov += (f - cam.fov) * k(7); cam.updateProjectionMatrix(); }
}
