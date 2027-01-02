// Die Erdkugel: ein Würfel mit 6 x M x M Feldern, zur Kugel aufgeblasen. Jedes Feld hat genau vier Nachbarn.
// Wie groß sie ist, hängt davon ab, für wie viele Leute die Welt angelegt wurde.
const AX = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]]; // Mitte, u, v
export const dirAt = (f, a, b) => { const [n, u, v] = AX[f], p = Math.tan(a * Math.PI / 4), q = Math.tan(b * Math.PI / 4), x = n[0] + u[0] * p + v[0] * q, y = n[1] + u[1] * p + v[1] * q, z = n[2] + u[2] * p + v[2] * q, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
export const LAND = .5, DEPTH = 24, MAX_CREW = 16;
export const SIZE = 2, sizeOf = (crew, size = SIZE) => 2 * Math.round((size > 1 ? 65 : 50) * /* Größe 1: Welten bis Version 4 */ Math.max(1, Math.min(MAX_CREW, crew)) ** .15);
const made = new Map();
export function globe(crew, size) { const M = sizeOf(crew, size); let g = made.get(M); if (!g) made.set(M, g = make(M)); return g; }
function make(M) {
  const R = M * 76 / 60, CELLS = 6 * M * M, at = (f, u, v) => (f * M + v) * M + u;
  const L = [0, 0, 0], locate = (x, y, z) => { // Seite des Würfels und Stelle darauf, in Feldern. Liefert immer dasselbe Array
    const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), f = Y >= X && Y >= Z ? (y > 0 ? 2 : 3) : X >= Z ? (x > 0 ? 0 : 1) : (z > 0 ? 4 : 5), [n, u, v] = AX[f], w = x * n[0] + y * n[1] + z * n[2];
    L[0] = f; L[1] = (Math.atan((x * u[0] + y * u[1] + z * u[2]) / w) * 4 / Math.PI + 1) / 2 * M; L[2] = (Math.atan((x * v[0] + y * v[1] + z * v[2]) / w) * 4 / Math.PI + 1) / 2 * M; return L;
  };
  const clamp = t => Math.max(0, Math.min(M - 1, Math.floor(t))), cellAt = (x, y, z) => { locate(x, y, z); return at(L[0], clamp(L[1]), clamp(L[2])); };
  const DIR = new Float32Array(CELLS * 3), NB = new Int32Array(CELLS * 4), BACK = new Uint8Array(CELLS * 4);
  // Seiten: 0 = -v, 1 = +u, 2 = +v, 3 = -u. NB = Nachbarfeld, BACK = dessen Seite, die zurückzeigt
  for (let f = 0; f < 6; f++) for (let v = 0; v < M; v++) for (let u = 0; u < M; u++) {
    const i = at(f, u, v), a = (u + .5) / M * 2 - 1, b = (v + .5) / M * 2 - 1; DIR.set(dirAt(f, a, b), i * 3);
    const e = 1.0005; NB[i * 4] = v ? at(f, u, v - 1) : cellAt(...dirAt(f, a, -e)); NB[i * 4 + 1] = u < M - 1 ? at(f, u + 1, v) : cellAt(...dirAt(f, e, b)); NB[i * 4 + 2] = v < M - 1 ? at(f, u, v + 1) : cellAt(...dirAt(f, a, e)); NB[i * 4 + 3] = u ? at(f, u - 1, v) : cellAt(...dirAt(f, -e, b));
  }
  for (let i = 0; i < CELLS; i++) for (let s = 0; s < 4; s++) for (let t = 0; t < 4; t++) if (NB[NB[i * 4 + s] * 4 + t] === i) BACK[i * 4 + s] = t;
  const dist = (i, j) => Math.acos(Math.max(-1, Math.min(1, DIR[i * 3] * DIR[j * 3] + DIR[i * 3 + 1] * DIR[j * 3 + 1] + DIR[i * 3 + 2] * DIR[j * 3 + 2]))) * R; // Meter über die Oberfläche
  const corners = i => { const f = i / (M * M) | 0, v = (i / M | 0) % M, u = i % M, g = k => k / M * 2 - 1; return [dirAt(f, g(u), g(v)), dirAt(f, g(u + 1), g(v)), dirAt(f, g(u + 1), g(v + 1)), dirAt(f, g(u), g(v + 1))]; };

  // Gelände: Startinsel oben, nach unten hin immer tiefer, dazwischen Hügel, die nach und nach als Inseln auftauchen
  const START = at(2, M / 2, M / 2), OFFICE = at(2, M / 2 + 6, M / 2 - 3), H = new Float32Array(CELLS), q = R / 76;
  const wave = (x, y, z) => Math.sin(x * 5.1 + 1) * Math.cos(z * 4.3 + y * 3) + .6 * Math.sin(z * 9.7 + x * 4 + 2) * Math.sin(y * 8.1 + 1) + .35 * Math.sin(x * 17 + z * 13) * Math.cos(y * 15 + z * 7);
  for (let i = 0; i < CELLS; i++) {
    const s = Math.acos(Math.max(-1, Math.min(1, DIR[i * 3 + 1]))) * R, n = wave(DIR[i * 3] * q, DIR[i * 3 + 1] * q, DIR[i * 3 + 2] * q), shore = 27 + n * 3, t = (s - shore) / (R * Math.PI - 15 - shore);
    const d = t <= 0 ? 0 : t >= 1 ? DEPTH : .3 + t * (DEPTH - 2) - n * Math.min(1, t * 7) * 2.6 * (1 - t * .5);
    H[i] = d <= 0 ? LAND : -Math.max(.3, Math.min(DEPTH - (t < 1 ? .5 : 0), Math.round(d * 10) / 10));
  }
  for (let go = true; go;) { go = false; for (let i = 0; i < CELLS; i++) for (let s = 0; s < 4; s++) { const lim = H[NB[i * 4 + s]] - 1; if (H[i] < lim) { H[i] = lim; go = true; } } } // höchstens 1 m pro Feld, damit man überall laufen kann
  const off = new Set(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) off.add(OFFICE + a + b * M);
  return { M, R, CELLS, at, cellAt, locate, DIR, NB, BACK, dist, corners, H, START, OFFICE, isOffice: i => off.has(i) };
}
