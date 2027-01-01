// Die Erdkugel: ein Würfel mit 6 x M x M Feldern, zur Kugel aufgeblasen. Jedes Feld hat genau vier Nachbarn.
export const M = 60, R = 76, CELLS = 6 * M * M;
const AX = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]]; // Mitte, u, v
export const dirAt = (f, a, b) => { const [n, u, v] = AX[f], p = Math.tan(a * Math.PI / 4), q = Math.tan(b * Math.PI / 4), x = n[0] + u[0] * p + v[0] * q, y = n[1] + u[1] * p + v[1] * q, z = n[2] + u[2] * p + v[2] * q, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
export const at = (f, u, v) => (f * M + v) * M + u;
export function cellAt(x, y, z) {
  const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), f = Y >= X && Y >= Z ? (y > 0 ? 2 : 3) : X >= Z ? (x > 0 ? 0 : 1) : (z > 0 ? 4 : 5), [n, u, v] = AX[f], w = x * n[0] + y * n[1] + z * n[2];
  const c = t => Math.max(0, Math.min(M - 1, Math.floor((Math.atan(t / w) * 4 / Math.PI + 1) / 2 * M)));
  return at(f, c(x * u[0] + y * u[1] + z * u[2]), c(x * v[0] + y * v[1] + z * v[2]));
}
export const DIR = new Float32Array(CELLS * 3), NB = new Int32Array(CELLS * 4), BACK = new Uint8Array(CELLS * 4);
// Seiten: 0 = -v, 1 = +u, 2 = +v, 3 = -u. NB = Nachbarfeld, BACK = dessen Seite, die zurückzeigt
for (let f = 0; f < 6; f++) for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
  const i = at(f, u, v), a = (u + .5) / M * 2 - 1, b = (v + .5) / M * 2 - 1; DIR.set(dirAt(f, a, b), i * 3);
  const e = 1.0005; NB[i * 4] = v ? at(f, u, v - 1) : cellAt(...dirAt(f, a, -e)); NB[i * 4 + 1] = u < M - 1 ? at(f, u + 1, v) : cellAt(...dirAt(f, e, b)); NB[i * 4 + 2] = v < M - 1 ? at(f, u, v + 1) : cellAt(...dirAt(f, a, e)); NB[i * 4 + 3] = u ? at(f, u - 1, v) : cellAt(...dirAt(f, -e, b));
}
for (let i = 0; i < CELLS; i++) for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (NB[NB[i * 4 + s] * 4 + t] === i) BACK[i * 4 + s] = t;
export const dot = (i, j) => DIR[i * 3] * DIR[j * 3] + DIR[i * 3 + 1] * DIR[j * 3 + 1] + DIR[i * 3 + 2] * DIR[j * 3 + 2];
export const dist = (i, j) => Math.acos(Math.max(-1, Math.min(1, dot(i, j)))) * R; // Meter über die Oberfläche
export const corners = i => { const f = i / (M * M) | 0, v = (i / M | 0) % M, u = i % M, g = k => k / M * 2 - 1; return [dirAt(f, g(u), g(v)), dirAt(f, g(u + 1), g(v)), dirAt(f, g(u + 1), g(v + 1)), dirAt(f, g(u), g(v + 1))]; };

// ---------- Gelände: Startinsel oben, nach unten hin wird der Ozean immer tiefer
export const LAND = .5, START = at(2, 30, 30);
export const H = new Float32Array(CELLS);
const noise = (x, y, z) => Math.sin(x * 5.1 + 1) * Math.cos(z * 4.3 + y * 3) + .6 * Math.sin(z * 9.7 + x * 4 + 2) * Math.sin(y * 8.1 + 1) + .35 * Math.sin(x * 17 + z * 13) * Math.cos(y * 15 + z * 7);
for (let i = 0; i < CELLS; i++) {
  const x = DIR[i * 3], y = DIR[i * 3 + 1], z = DIR[i * 3 + 2], s = Math.acos(Math.min(1, y)) * R, n = noise(x, y, z), shore = 25 + n * 3;
  let d = s < shore ? 0 : .5 + (s - shore) * .036 + Math.max(0, s - 45) / 60 * n * 1.3;
  if (s > 55 && n > 1.02) d = 0;                       // kleine Nebeninseln
  if (s > R * Math.PI - 15) d = 10;                    // tiefstes Loch, genau gegenüber
  H[i] = d <= 0 ? LAND : -Math.max(.5, Math.min(10, Math.round(d * 2) / 2));
}
for (let go = true; go;) { go = false; for (let i = 0; i < CELLS; i++) for (let s = 0; s < 4; s++) { const lim = H[NB[i * 4 + s]] - 1; if (H[i] < lim) { H[i] = lim; go = true; } } } // höchstens 1 m pro Feld, damit man überall laufen kann
export const CAP = Float64Array.from(H, h => h < 0 ? 20 * h * h : 0); // Liter pro Feld
export const TOTAL = CAP.reduce((a, b) => a + b);
export const OFFICE = at(2, 35, 27); // Mitte des Wasserbüros, 3x3 Felder
const off = new Set(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) off.add(OFFICE + a + b * M);
export const isOffice = i => off.has(i);
