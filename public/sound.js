// Ton: lädt die Geräusche aus sounds/ und mischt sie. Alles CC0, Herkunft und Mischung siehe sounds/QUELLEN.md
const VOL = { slurp: .5, full: .7, dump: .7, coin: .5, buy: .55, wood: .6, metal: .55, pipe: .5, pump: .5, unlock: .6, sea: .3 };
// Schleifen: abgespielt wird nur die Mitte der Datei, damit die Pausen am MP3-Rand nicht stören
const LOOP = { slurp: [.15, 3.15], pump: [.15, 4.15], sea: [.15, 18.15] };
let ac, out, muted = false; const buf = {}, loops = {}, last = {};
const source = (k, at, rate = 1) => { const s = ac.createBufferSource(), g = ac.createGain(), l = LOOP[k]; s.buffer = buf[k]; s.playbackRate.value = rate; if (l) { s.loop = true; s.loopStart = l[0]; s.loopEnd = l[1]; } s.connect(g).connect(out); s.start(at, l ? l[0] : 0); return g.gain; };
export function startSound() { // nur aus einem Klick heraus, sonst bleibt der Browser stumm
  if (ac) { ac.resume?.().catch(() => {}); return; } try { ac = new AudioContext(); } catch { return; }
  out = ac.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ac.destination);
  for (const k in VOL) fetch(`sounds/${k}.mp3`).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(b => { buf[k] = b; if (LOOP[k]) { loops[k] = source(k, 0); loops[k].value = 0; } }).catch(() => console.warn('Geräusch fehlt:', k));
  document.addEventListener('visibilitychange', () => (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}));
}
export function setMute(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 1, ac.currentTime, .02); }
// Einmaliges Geräusch. Kleine Tonhöhenunterschiede, damit es sich nicht abnutzt; gap verhindert Salven
export function play(k, { delay = 0, gap = 90, vary = .06 } = {}) { const n = performance.now(); if (!buf[k] || muted || document.hidden || n - (last[k] ?? -1e9) < gap) return; last[k] = n; source(k, ac.currentTime + delay, 1 + (Math.random() * 2 - 1) * vary).value = VOL[k]; }
// Lautstärke einer Schleife, 0 bis 1, weich nachgezogen
const level = {};
export function loop(k, v) { if (!loops[k] || Math.abs((level[k] ?? 0) - v) < .01) return; level[k] = v; loops[k].setTargetAtTime(v * VOL[k], ac.currentTime, k === 'slurp' ? .03 : .25); }
export const soundState = () => ({ state: ac?.state, loaded: Object.keys(buf), level, last });
