// Spielregeln. Laufen unverändert auf dem Server (Mehrspieler) und im Browser (Solo).
import { globe, DEPTH, MAX_CREW, SIZE } from './globe.js';

// ---------- Ausrüstung: kauft und trägt jeder selbst
export const STRAWS = [
  { name: 'Papierstrohhalm', v: .5, cost: 0 }, { name: 'Cocktailstrohhalm', v: .8, cost: 40 }, { name: 'XXL-Strohhalm', v: 1.3, cost: 220 },
  { name: 'Gartenschlauch', v: 2.1, cost: 1200 }, { name: 'Feuerwehrschlauch', v: 3.5, cost: 7000 }, { name: 'Kanalrohr', v: 6, cost: 40000 }, { name: 'Schwarzes Loch am Stiel', v: 11, cost: 250000 }];
export const MOUTHS = [
  { name: 'Normaler Mund', v: 2, cost: 0 }, { name: 'Dicke Backen', v: 3, cost: 25 }, { name: 'Hamsterbacken', v: 4.5, cost: 150 },
  { name: 'Pelikanschnabel', v: 7, cost: 900 }, { name: 'Kugelfischbacken', v: 11, cost: 5000 }, { name: 'Nilpferdmaul', v: 18, cost: 28000 }, { name: 'Walmaul', v: 30, cost: 160000 }];
export const PAILS = [
  { name: 'Kein Eimer', v: 0, cost: 0 }, { name: 'Sandeimer', v: 6, cost: 400 }, { name: 'Putzeimer', v: 11, cost: 2500 },
  { name: 'Regentonne auf Rädern', v: 20, cost: 15000 }, { name: 'Badewanne auf Rädern', v: 38, cost: 90000 }, { name: 'Tankanhänger', v: 75, cost: 500000 }];
export const GEAR = { straw: STRAWS, mouth: MOUTHS, pail: PAILS };
export const SKILL = { // gilt für alle, in kleinen Schritten
  size: { name: 'Mundgröße', info: '20 % mehr Platz im Mund', base: 20, grow: 2.4, max: 10 },
  suck: { name: 'Saugkraft', info: '20 % schneller trinken', base: 20, grow: 2.4, max: 10 },
  speed: { name: 'Tempo', info: '10 % schneller laufen und schwimmen', base: 50, grow: 2.4, max: 10 },
  air: { name: 'Luft', info: '20 % länger tauchen', base: 40, grow: 2, max: 10 },
  carry: { name: 'Tragekraft', info: 'Ein voller Eimer bremst 10 % weniger', base: 150, grow: 2.4, max: 10 },
};
export const skill = (g, k) => k === 'speed' ? 1 + .1 * (g.sk.speed | 0) : k === 'carry' ? 1 - .1 * (g.sk.carry | 0) : 1.2 ** (g.sk[k] | 0); // carry: so viel Bremswirkung bleibt
export const AIR = 25, breath = g => AIR * skill(g, 'air'); // Sekunden unter Wasser
export const holds = g => MOUTHS[g.mouth].v * skill(g, 'size');
export const SCOOP = 3, DUMP = .7, ARM = 9, DUMP_REACH = 6.5; // Sekunden für einen vollen Eimer, fürs Ausleeren; Meter

// ---------- Bauteile: liegen im Inventar dessen, der sie gekauft oder abgebaut hat. at: ab so viel Prozent leerem Ozean
// meter: wird gezogen und pro Meter bezahlt, cost gilt je Feld von 2 m
// kw: Strombedarf bei voller Leistung. gen: Stromquelle mit so viel Kilowatt bei bestem Wetter. store/power/eff: Stromspeicher in Kilowattsekunden
export const BUILD = {
  camel:   { name: 'Kamel', cost: 400, grow: 1.5, at: 0.6, pack: 1, info: 'Läuft allein zum Wasser und zurück. Muss neben einer Ausleerstation stehen' },
  wind:    { name: 'Windrad', cost: 400, grow: 1.1, at: 1.5, pack: 1, gen: 4, info: 'Macht Strom, mal mehr, mal weniger' },
  pole:    { name: 'Strommast', cost: 25, grow: 1, at: 1.5, pack: 1, info: 'Versorgt alles im Umkreis von 9 m. Masten verbinden sich bis 18 m' },
  pipe:    { name: 'Rohr', cost: 10, grow: 1, at: 1.5, pack: 1, meter: 1, info: 'Leitet Wasser weiter. Einfach ziehen, bezahlt wird pro Meter' },
  pump:    { name: 'Pumpe', cost: 1200, grow: 1.16, at: 1.5, rate: .5, pack: 1, kw: 1, info: 'Saugt Wasser aus der Nähe an. Braucht Strom' },
  station: { name: 'Ausleerstation', cost: 1200, grow: 1.5, at: 2.2, pack: 1, info: 'Kauft Wasser, aus Mund, Eimer, Rohr, Band oder vom Kamel' },
  valve:   { name: 'Ventil', cost: 200, grow: 1, at: 2.9, rate: 24, pack: 1, info: 'Teilt ein Rohr auf drei Ausgänge auf, in Prozent einstellbar' },
  battery: { name: 'Batterie', cost: 700, grow: 1.1, at: 4.8, pack: 1, store: 1800, power: 12, eff: 1, info: 'Speichert überschüssigen Strom für Nacht und Flaute' },
  solar:   { name: 'Solarpanel', cost: 1000, grow: 1.1, at: 5.5, pack: 1, gen: 16, info: 'Macht viel Strom, aber nur auf der Tagseite' },
  filter:  { name: 'Sandfilter', cost: 600, grow: 1.15, at: 3.6, rate: 1.5, pack: 1, kw: .5, from: 1, value: 1.8, info: 'Macht Meerwasser 1,80 € statt 1 € wert' },
  tower:   { name: 'Wasserturm', cost: 2000, grow: 1.15, at: 7, rate: 12, pack: 1, hold: 3000, info: 'Sammelt bis zu 3.000 Liter und lässt sie ohne Strom ablaufen' },
  dive:    { name: 'Tauchpumpe', cost: 9000, grow: 1.2, at: 9.5, rate: 2, pack: 1, kw: 4, info: 'Starke Pumpe mit doppelt so langem Schlauch. Braucht viel Strom' },
  desal:   { name: 'Entsalzer', cost: 3500, grow: 1.15, at: 7.8, rate: 2.5, pack: 1, kw: 2, from: 1.8, value: 3, salt: .4, info: 'Macht gefiltertes Wasser 3 € wert. Das Salz bringt 0,40 € pro Liter extra' },
  big:    { name: 'Großpumpe', cost: 120000, grow: 1.11, at: 20, rate: 20, pack: 1, kw: 25, info: 'Riesig und teuer. Saugt so viel wie 40 kleine Pumpen und frisst sehr viel Strom' },
  storm:   { name: 'Sturmrad', cost: 6000, grow: 1.12, at: 11, pack: 1, gen: 35, info: 'Riesiges Windrad, so stark wie neun kleine' },
  fine:    { name: 'Großfilter', cost: 9000, grow: 1.11, at: 14.5, rate: 20, pack: 1, kw: 4, from: 1, value: 1.8, info: 'Reinigt so viel wie 13 Sandfilter. Einer reicht für eine Großpumpe' },
  fizz:    { name: 'Sprudler', cost: 12000, grow: 1.15, at: 12.5, rate: 4, pack: 1, kw: 2, from: 3, value: 4.8, info: 'Macht entsalztes Wasser 4,80 € wert' },
  lemo:    { name: 'Limo-Mixer', cost: 30000, grow: 1.15, at: 16, rate: 5, pack: 1, kw: 3, from: 4.8, value: 8, info: 'Macht Sprudel 8 € wert' },
  salin:   { name: 'Großentsalzer', cost: 30000, grow: 1.11, at: 18.5, rate: 20, pack: 1, kw: 9, from: 1.8, value: 3, salt: .4, info: 'So stark wie acht Entsalzer. Einer reicht für eine Großpumpe' },
  gush:    { name: 'Großsprudler', cost: 60000, grow: 1.11, at: 21, rate: 20, pack: 1, kw: 7, from: 3, value: 4.8, info: 'So stark wie fünf Sprudler. Einer reicht für eine Großpumpe' },
  brew:    { name: 'Limofabrik', cost: 120000, grow: 1.11, at: 23, rate: 20, pack: 1, kw: 9, from: 4.8, value: 8, info: 'So stark wie vier Limo-Mixer. Eine reicht für eine Großpumpe' },
  bottle:  { name: 'Abfüller', cost: 150000, grow: 1.11, at: 25, rate: 20, pack: 1, kw: 9, times: 1.5, info: 'Flaschen sind anderthalbmal so viel wert, Limo also 12 €. Einer reicht für eine Großpumpe' },
  main:    { name: 'Hauptleitung', cost: 400, grow: 1, at: 16.5, pack: 1, meter: 1, info: 'Dickes Rohr mit zehnmal so viel Platz. Einfach über alte Rohre ziehen. Je mehr vom Rohrnetz Hauptleitung ist, desto mehr passt durch' },
  geo:     { name: 'Erdwärmekraftwerk', cost: 1500000, grow: 1.11, at: 38, pack: 1, gen: 350, steady: 1, info: 'Liefert Tag und Nacht gleich viel Strom, bei jedem Wetter' },
  juice:   { name: 'Saftpresse', cost: 4000000, grow: 1.11, at: 45, rate: 40, pack: 1, kw: 25, from: 8, value: 13, info: 'Macht aus Limo Fruchtlimo für 13 €. Eine reicht für zwei Großpumpen' },
  giga:    { name: 'Pumpwerk', cost: 40000000, grow: 1.11, at: 52, rate: 200, pack: 1, kw: 180, info: 'Saugt so viel wie zehn Großpumpen und reicht dreimal so weit wie der Schlauch' },
  works:   { name: 'Wasserwerk', cost: 30000000, grow: 1.11, at: 59, rate: 200, pack: 1, kw: 90, from: 1, value: 3, salt: .4, info: 'Filtert und entsalzt in einem Schritt, genug für ein ganzes Pumpwerk' },
  ice:     { name: 'Kühlhaus', cost: 50000000, grow: 1.11, at: 67, rate: 200, pack: 1, kw: 150, from: 13, value: 20, info: 'Eiskalte Fruchtlimo ist 20 € wert. In Flaschen sogar 30 €' },
  belt:    { name: 'Fließband', cost: 120, grow: 1, at: 25, pack: 1, meter: 1, info: 'Bringt Flaschen vom Abfüller zur Station. Einfach ziehen' },
  electro: { name: 'Elektrolyse', cost: 60000, grow: 1.15, at: 33, pack: 1, store: 40000, power: 80, eff: .7, h2: .25, info: 'Speichert sehr viel Strom als Wasserstoff, 70 % kommen zurück. Ist sie voll, verkauft sie den Rest' },
};
export const SOURCE = t => BUILD[t].gen || BUILD[t].store, POWERED = t => !!(BUILD[t].kw || SOURCE(t)); // hängt am Stromnetz
export const GRID_R = { pole: 9, link: 18, near: 5 }, CAMEL = { load: 5, speed: 2.5, stop: 6, near: 9 }; // Meter; Liter, Meter pro Sekunde, Sekunden fürs Trinken und Ausleeren
export const SPLITS = [['gleich', 1, 1, 1], ['50 / 25 / 25', 2, 1, 1], ['80 / 10 / 10', 8, 1, 1], ['0 / 50 / 50', 0, 1, 1]]; // Ventil: geradeaus, rechts, links. Ein Ausgang ohne Rohr bekommt nichts
export const DAY = 1440; // Sekunden, die ein Tag dauert
// Richtung zur Sonne, von der Mitte der Kugel aus. Zu Beginn ist auf der Startinsel Mittag
export const sunDir = t => { const a = t / DAY * 2 * Math.PI, l = Math.hypot(1, .35); return [Math.sin(a) / l, Math.cos(a) / l, .35 / l]; };
export const windAt = t => .75 + .25 * Math.sin(t / 83) * Math.cos(t / 211);
export const UP = { // gilt für alle, höchstens zehn Stufen
  price: { name: 'Mehr Geld pro Liter', info: '20 % vom Grundpreis mehr', base: 80, grow: 2.9, max: 10, at: 0 },
  camel: { name: 'Schnellere Kamele', info: 'Kamele laufen 8 % schneller', base: 600, grow: 2, max: 10, at: 0.9, f: 1.08 },
  hump:  { name: 'Größere Höcker', info: 'Kamele tragen 8 % mehr', base: 600, grow: 2, max: 10, at: 1.2, f: 1.08 },
  power: { name: 'Bessere Stromquellen', info: 'Windräder und Solarpanels liefern 20 % mehr', base: 1500, grow: 2.4, max: 10, at: 2.5, f: 1.2 },
  pump:  { name: 'Stärkere Pumpen', info: 'Pumpen fördern 20 % mehr', base: 2000, grow: 2.5, max: 10, at: 3.2, f: 1.2 },
  hose:  { name: 'Längere Saugschläuche', info: 'Pumpen reichen 6 m weiter', base: 600, grow: 2, max: 10, at: 1.8 },
  pipe:  { name: 'Dickere Rohre', info: 'Jedes Rohrnetz schafft 50 % mehr', base: 800, grow: 2.2, max: 10, at: 4.2, f: 1.5 },
  salt:  { name: 'Feineres Salz', info: 'Salz bringt 25 % mehr', base: 6000, grow: 2.2, max: 10, at: 13, f: 1.25 },
  eff:   { name: 'Sparsame Motoren', info: 'Maschinen brauchen 6 % weniger Strom', base: 15000, grow: 2.2, max: 10, at: 17.5, f: .94 },
  brand: { name: 'Eigene Marke', info: 'Alles, was ihr verkauft, bringt 20 % mehr', base: 8000000, grow: 2.1, max: 10, at: 30, f: 1.2 },
  turbo: { name: 'Turbopumpen', info: 'Alle Pumpen fördern noch einmal 15 % mehr', base: 200000000, grow: 1.7, max: 10, at: 75, f: 1.15 },
  label: { name: 'Schönere Flaschen', info: 'Flaschen sind 10 % mehr wert', base: 150000000, grow: 1.7, max: 10, at: 82, f: 1.1 },
  mach:  { name: 'Stärkere Anlagen', info: 'Filter, Entsalzer, Sprudler, Mixer und Abfüller schaffen 30 % mehr', base: 2500, grow: 2.4, max: 10, at: 5, f: 1.3 },
};
export const HOSE_UP = 6, mulOf = (k, n) => k === 'price' ? 1 + .2 * n : UP[k].f ** n; // Wirkung bei Stufe n
// Bis Version 4 gab es viele kleine Stufen. So viele neue Stufen wirken mindestens genauso stark
const LESS = { size: .268, suck: .268, air: .268, speed: .5, carry: .5, price: .25, pump: .268, power: .268, mach: .268, hose: .34, pipe: .236, camel: .634, hump: .634 }, less = (k, n) => Math.max(0, Math.min(10, Math.ceil((n | 0) * (LESS[k] || 1) - .02)));
export const ZONES = [[0, 'Startinsel'], [5, 'Sandbänke'], [15, 'Korallenriff'], [30, 'Schiffswracks'], [50, 'Versunkene Stadt'], [75, 'Tiefsee'], [95, 'Tiefster Graben']];
export const PUMPS = { pump: 1, dive: 2, big: 2, giga: 3 }; // so viel mal so weit wie der Schlauch reichen sie
export const priceOf = up => mulOf('price', up.price) * mulOf('brand', up.brand); // Preis für alles Verkaufte
export const PIPE_CAP = 8, MAIN = 10, BELT_CAP = 40, HOSE = 14;

// ---------- Ozean: ein einziger Wasserstand. Je mehr Leute, desto mehr Wasser. Eingestellt mit test/bot.mjs auf rund 10 Stunden
const LITRES = [[1, 58e6], [2, 98e6], [4, 145e6], [8, 190e6], [16, 245e6]], CURVE = .4, OLD_CURVE = .33, EASE = 400;
export const total = crew => { let k = 0; while (k < 3 && crew > LITRES[k + 1][0]) k++; const [a, A] = LITRES[k], [b, B] = LITRES[k + 1]; return Math.round(A * (B / A) ** (Math.log(crew / a) / Math.log(b / a)) / 1000) * 1000; };
const ALT = { 1: 8.5e6, 2: 10.8e6, 4: 14e6, 8: 19.6e6, 16: 30.4e6 }; // Wassermenge in Version 3, damit alte Welten ihren Wasserstand behalten
const oldTotal = crew => { const k = [1, 2, 4, 8].findLast(n => n <= crew), a = ALT[k], b = ALT[2 * k] ?? a; return Math.round(a * (b / a) ** Math.log2(crew / k) / 1000) * 1000; };
// Anteil des leeren Ozeans (0 bis 1). Anfangs sinkt der Spiegel pro Liter schneller, damit von Anfang an Land auftaucht
export const drainedShare = (d, all, c = CURVE) => ((d + EASE) ** c - EASE ** c) / ((all + EASE) ** c - EASE ** c);

export const stepCost = (k, n) => n < k.max ? Math.round(k.base * k.grow ** n) : Infinity; // Preis der nächsten Stufe
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec = (v, hi) => Array.isArray(v) && v.length === 3 && v.every(n => num(n, -hi, hi));

// Wasseranschluss eines Bauteils auf einer Seite: n = Rohr oder Pumpe, i = Eingang, o = Ausgang, p und r = Ausgänge des Ventils nach rechts und links
export function port(b, side) {
  if (b.t === 'pipe' || PUMPS[b.t]) return 'n'; if (!BUILD[b.t].rate) return '';
  const k = (side - b.d + 4) % 4; if (k === 2) return 'i'; if (k === 0) return b.t === 'bottle' ? '' : 'o'; return b.t === 'valve' ? k === 1 ? 'p' : 'r' : '';
}
// Stromkabel: welche Masten, Quellen und Maschinen hängen zusammen. Liefert Kabel als Paare von Feldern
export function wiring(g, map) {
  const all = [], hubs = [], lines = []; for (const [i, b] of map) if (b.t === 'pole') hubs.push([i, b.t]); else if (POWERED(b.t)) { all.push([i, b.t]); if (SOURCE(b.t)) hubs.push([i, b.t]); }
  hubs.forEach(([i, t], n) => { const r = GRID_R[t === 'pole' ? 'pole' : 'near']; if (t === 'pole') for (let m = n + 1; m < hubs.length; m++) if (hubs[m][1] === 'pole' && g.dist(i, hubs[m][0]) <= GRID_R.link) lines.push([i, hubs[m][0]]); for (const [j, u] of all) if (j !== i && g.dist(i, j) <= r && !(t !== 'pole' && SOURCE(u) && j < i)) lines.push([i, j]); });
  return lines;
}

// ---------- Ziele: eins nach dem anderen. Belohnung: zwei Minuten Ertrag der Anlage, mindestens min
const cashNow = w => w.flow.cash * w.mult('price'), G = (text, get, n, min, unit = '') => ({ text, get, n, min, unit });
export const GOALS = [
  G('Trinkt 30 Liter', w => w.drained, 30, 10, 'L'), G('Verdient 300 €', w => w.earned, 300, 60, '€'), G('Stellt ein Kamel auf', w => w.have('camel'), 1, 200), G('Macht 3 kW Strom', w => w.flow.gen, 3, 300, 'kW'), G('Betreibt 3 Pumpen', w => w.have('pump'), 3, 600),
  G('Pumpt 5 Liter pro Sekunde', w => w.flow.litres, 5, 800, 'L/s'), G('Verkauft sauberes Wasser', w => w.have('filter') + w.have('fine'), 1, 600), G('Verdient 20 € pro Sekunde', cashNow, 20, 1500, '€/s'), G('Pumpt 20 Liter pro Sekunde', w => w.flow.litres, 20, 4000, 'L/s'), G('Verkauft Salz', w => w.flow.salt, .5, 4000, '€/s'),
  G('Verdient 100 € pro Sekunde', cashNow, 100, 1e4, '€/s'), G('Stellt ein Sturmrad auf', w => w.have('storm'), 1, 1e4), G('Pumpt 50 Liter pro Sekunde', w => w.flow.litres, 50, 2e4, 'L/s'), G('Macht 100 kW Strom', w => w.flow.gen, 100, 2e4, 'kW'), G('Verdient 250 € pro Sekunde', cashNow, 250, 3e4, '€/s'), G('Stellt einen Großfilter auf', w => w.have('fine'), 1, 3e4), G('Pumpt 100 Liter pro Sekunde', w => w.flow.litres, 100, 5e4, 'L/s'), G('Verkauft Limo', w => w.have('lemo') + w.have('brew'), 1, 5e4), G('Verdient 600 € pro Sekunde', cashNow, 600, 8e4, '€/s'),
  G('Stellt eine Großpumpe auf', w => w.have('big'), 1, 1e5), G('Pumpt 500 Liter pro Sekunde', w => w.flow.litres, 500, 2e5, 'L/s'), G('Verdient 5.000 € pro Sekunde', cashNow, 5000, 5e5, '€/s'), G('Verkauft Flaschen', w => w.have('bottle'), 1, 5e5), G('Zieht 100 m Hauptleitung', w => w.have('main') * 2, 100, 5e5, 'm'), G('Baut ein Erdwärmekraftwerk', w => w.have('geo'), 1, 1e6), G('Verkauft Fruchtlimo', w => w.have('juice'), 1, 2e6), G('Pumpt 2.000 Liter pro Sekunde', w => w.flow.litres, 2000, 1e6, 'L/s'), G('Macht die Hälfte leer', w => w.share * 100, 50, 1e6, '%'), G('Macht 1.000 kW Strom', w => w.flow.gen, 1000, 1e6, 'kW'), G('Verdient 20.000 € pro Sekunde', cashNow, 2e4, 2e6, '€/s'), G('Baut ein Pumpwerk', w => w.have('giga'), 1, 5e6), G('Baut ein Wasserwerk', w => w.have('works'), 1, 5e6), G('Kühlt die Limo', w => w.have('ice'), 1, 1e7), G('Verdient 1 Mio. € pro Sekunde', cashNow, 1e6, 2e7, '€/s'), G('Macht 90 % leer', w => w.share * 100, 90, 1e6, '%'),
];

export class World {
  constructor(save, now = Date.now(), crew = 1) {
    this.crew = save?.crew || Math.max(1, Math.min(MAX_CREW, Math.round(crew) || 1)); this.size = save ? save.size || 1 : SIZE; this.g = globe(this.crew, this.size); this.all = save?.v === 5 ? save.all : total(this.crew);
    Object.assign(this, { money: 0, earned: 0, time: 0, drained: 0, done: false, last: now, up: Object.fromEntries(Object.keys(UP).map(k => [k, 0])), gear: {}, team: { straw: 0, mouth: 0, pail: 0, sk: {} } });
    this.b = new Map(); this.players = new Map(); this.dirty = true; this.version = 0; this.events = []; this.flow = { litres: 0, cash: 0, gen: 0, draw: 0, need: 0, salt: 0 }; this.grids = []; this.wired = false; this.until = Infinity; this.step = 6;
    if (save) {
      for (const k of ['money', 'earned', 'time', 'drained', 'done', 'last']) this[k] = save[k];
      if (save.v < 5 && !this.done) { const s = drainedShare(save.drained, save.all || oldTotal(this.crew), OLD_CURVE), e = EASE ** CURVE; this.drained = (s * ((this.all + EASE) ** CURVE - e) + e) ** (1 / CURVE) - EASE; } // gleicher Wasserstand im anders großen Ozean
      if (this.done) this.drained = this.all;
      Object.assign(this.up, save.up); for (const k in save.gear) { // früher hatte jeder eigene Upgrades: das beste von allen zählt jetzt für alle
        const o = save.gear[k], lv = (q, n) => save.v < 5 ? less(q, n) : n | 0, T = this.team, g = this.me(k); g.m = o.m || 0; g.p = o.p || 0; g.inv = { ...o.inv }; for (const q of ['straw', 'mouth', 'pail']) T[q] = Math.max(T[q], o[q] | 0); for (const q in o.sk) T.sk[q] = Math.max(T.sk[q] | 0, lv(q, o.sk[q]));
      }
      if (save.v < 5) for (const k in this.up) this.up[k] = less(k, this.up[k]);
      for (const g of Object.values(this.gear)) for (const k in BUILD) if (BUILD[k].meter && g.inv[k]) { this.money += g.inv[k] * BUILD[k].cost; delete g.inv[k]; } // Rohre und Bänder liegen nicht mehr im Inventar
      for (const [i, t, d, x] of save.b) if (BUILD[t]) this.b.set(i, { t, d, ...x });
      if (save.v === 3) for (const b of this.b.values()) if (BUILD[b.t].kw) b.free = 1; // Maschinen aus Version 3 laufen ohne Strom weiter
    }
    this.sink(0); this.goal = save?.goal || 0; if (save && save.goal == null) { this.solve(); while (GOALS[this.goal]?.get(this) >= GOALS[this.goal].n) this.goal++; }
  }
  have(t) { let n = 0; for (const b of this.b.values()) if (t === 'main' ? b.big : b.t === t) n++; return n; }
  get left() { return this.all - this.drained; }
  mult(k) { return k === 'price' ? priceOf(this.up) : mulOf(k, this.up[k]); }
  // Werkzeug und Skills gehören allen: jeder Spieler zeigt auf dasselbe team. Eigen sind nur Mund- und Eimerinhalt und die Bauteile
  me(pid) { const T = this.team; return this.gear[pid] ??= Object.defineProperties({ m: 0, p: 0, inv: {} }, Object.fromEntries(['straw', 'mouth', 'pail', 'sk'].map(k => [k, { enumerable: true, get: () => T[k], set: v => { T[k] = v; } }]))); }
  count(t) { let n = 0; for (const b of this.b.values()) if (b.t === t) n++; for (const k in this.gear) n += this.gear[k].inv[t] | 0; return n; }
  cost(t, n = this.count(t)) { return Math.round(BUILD[t].cost * BUILD[t].grow ** (BUILD[t].grow > 1 ? n : 0)); }
  get reach() { return HOSE + HOSE_UP * this.up.hose; }
  open(at) { return this.share * 100 >= at; }

  // ---------- Wasser
  sink(l) { // nimmt Liter aus dem Ozean und senkt den Spiegel, überall gleich
    const t = Math.max(0, Math.min(l, this.left)), old = this.share * 100; this.drained += t; if (this.left < .5) this.drained = this.all;
    this.share = Math.min(1, drainedShare(this.drained, this.all)); this.level = this.left > 0 ? -(DEPTH - .02) * this.share : -DEPTH; // die letzte Pfütze bleibt bis zum letzten Liter nass
    if (t > 0) { const now = this.share * 100; for (const k in BUILD) if (old < BUILD[k].at && now >= BUILD[k].at) this.events.push({ k: 'open', n: BUILD[k].name }); for (const [at, n] of ZONES) if (old < at && now >= at) this.events.push({ k: 'zone', n }); }
    return t;
  }
  wet(i) { return this.g.H[i] < this.level - .01; }
  nextWet(i, b = {}) { // nächstes nasses Feld in Reichweite einer Pumpe, sonst -1. Merkt sich das Ergebnis, weil der Spiegel nur sinkt
    if (b.to >= 0 && this.wet(b.to)) return b.to; const far = b.t === 'camel' ? 1e9 : this.reach * PUMPS[b.t]; if (b.dry === far) return -1;
    const { NB, dist } = this.g, seen = new Set([i]); let ring = [i], best = -1, bd = Infinity, extra = 0;
    while (ring.length && extra < 3) { const next = []; for (const c of ring) { const d = dist(i, c); if (d > far) continue; if (d < bd && this.wet(c)) { bd = d; best = c; } for (let s = 0; s < 4; s++) { const j = NB[c * 4 + s]; if (!seen.has(j)) { seen.add(j); next.push(j); } } } if (best >= 0) extra++; ring = next; }
    b.to = best; b.dry = best < 0 ? far : 0; return best;
  }

  // ---------- Strom: wer hängt an welchem Netz. Nur nach Umbauten neu
  wire() {
    this.wired = true; const par = new Map(), find = k => { while (par.get(k) !== k) k = par.get(k); return k; }; for (const [i, b] of this.b) if (b.t === 'pole' || POWERED(b.t)) par.set(i, i);
    for (const [a, b] of wiring(this.g, this.b)) par.set(find(a), find(b));
    const nets = new Map(); for (const i of par.keys()) { const b = this.b.get(i), k = find(i); let n = nets.get(k); if (!n) nets.set(k, n = { src: [], use: [], store: [], f: 1 }); b.grid = n; if (BUILD[b.t].gen) n.src.push([i, b]); else if (BUILD[b.t].store) n.store.push(b); else if (BUILD[b.t].kw && !b.free) n.use.push(b); }
    this.grids = [...nets.values()];
  }
  solve() {
    if (!this.wired) this.wire(); this.dirty = false; this.version++; const gain = this.mult('power'), eff = this.mult('eff'), sun = sunDir(this.time), wind = windAt(this.time), { DIR } = this.g;
    let weather = false; this.store = []; this.takers = [];
    for (const b of this.b.values()) { if (BUILD[b.t].store || b.t === 'tower') { b.w ??= 0; b.wv ??= 1; b.p = 0; b.in = 0; this.store.push(b); const max = BUILD[b.t].store || BUILD.tower.hold; if (!b.w) b.on = false; else if (b.w > max * .03) b.on = true; if (b.w >= max) b.brim = true; else if (b.w < max * .97) b.brim = false; } // on und brim verhindern, dass ein fast leerer oder fast voller Speicher hin und her schaltet
      if (PUMPS[b.t] || b.t === 'camel') this.takers.push(b); }
    for (const n of this.grids) {
      n.gen = 0; for (const [i, b] of n.src) { weather = true; b.now = BUILD[b.t].gen * gain * (b.t === 'wind' || b.t === 'storm' ? wind : BUILD[b.t].steady ? 1 : Math.min(1, 1.3 * Math.max(0, DIR[i * 3] * sun[0] + DIR[i * 3 + 1] * sun[1] + DIR[i * 3 + 2] * sun[2]))); n.gen += b.now; }
      n.have = n.gen + n.store.reduce((a, b) => a + (b.on ? BUILD[b.t].power : 0), 0); n.f = n.have > 0 ? 1 : 0;
    }
    // Erst mit vollem Strom rechnen. Reicht er in einem Netz nicht, laufen dort alle im gleichen Maß langsamer
    for (let k = 0; k < 4; k++) {
      this.water(); let ok = true;
      for (const n of this.grids) { n.draw = n.use.reduce((a, b) => a + BUILD[b.t].kw * eff * b.e.q / b.e.full, 0); n.need ??= 0; if (!k) n.need = n.have > 0 ? n.draw : n.use.reduce((a, b) => a + BUILD[b.t].kw * eff, 0); if (n.draw > n.have * 1.002) { n.f *= n.have / n.draw; ok = false; } }
      if (ok) break;
    }
    let until = weather ? this.step : Infinity, gen = 0, draw = 0, need = 0, h2 = 0;
    for (const n of this.grids) { // Überschuss in die Speicher, Mangel aus den Speichern
      gen += n.gen; draw += n.draw; need += n.need; let net = n.gen - n.draw; const up = net > 0;
      for (const t of ['battery', 'electro']) { const l = n.store.filter(b => b.t === t && (up ? b.w < BUILD[t].store || t === 'electro' : b.on)), p = Math.min(Math.abs(net), l.length * BUILD[t].power) / (l.length || 1); for (const b of l) { if (up) { if (b.w >= BUILD[t].store) h2 += p * BUILD[t].h2; else b.p = p * BUILD[t].eff; } else b.p = -p; net += up ? -p : p; } }
      for (const b of n.store) { b.s = b.w >= BUILD[b.t].store ? 'full' : b.p > 1e-6 ? 'load' : b.p < -1e-6 ? 'give' : n.use.length || n.src.length ? 'ok' : 'alone'; } for (const [, b] of n.src) b.s = !n.use.length && !n.store.length ? 'alone' : b.now < .01 ? 'night' : 'ok';
    }
    for (const b of this.store) { const max = b.t === 'tower' ? BUILD.tower.hold : BUILD[b.t].store; if (b.p > 1e-6 && b.w < max) until = Math.min(until, (max - b.w) / b.p); if (b.p < -1e-6) until = Math.min(until, b.w / -b.p); }
    this.until = until; Object.assign(this.flow, { gen, draw, need, h2 }); this.flow.cash += h2;
  }
  // ---------- Wasserfluss. Gerechnet wird mit Mengen pro Sekunde, nicht mit einzelnen Tropfen.
  water() {
    const { NB, BACK, dist } = this.g, par = new Map(), find = k => { let p = k; while (par.get(p) !== p) p = par.get(p); par.set(k, p); return p; };
    const key = (i, side) => { const b = this.b.get(i), p = b ? port(b, side) : ''; return p && p + i; };
    for (const i of this.b.keys()) for (const k of 'niopr') par.set(k + i, k + i);
    const toOffice = new Set();
    for (const i of this.b.keys()) for (let s = 0; s < 4; s++) {
      const p = key(i, s); if (!p) continue; const j = NB[i * 4 + s];
      if (this.isSink(j)) { toOffice.add(p); continue; } const q = key(j, BACK[i * 4 + s]); if (q) par.set(find(p), find(q));
    }
    const nets = new Map(), net = k => { const r = find(k); let n = nets.get(r); if (!n) nets.set(r, n = { src: [], sink: [], office: false, pipe: false, len: 0, thick: 0, f: 0, v: 0 }); return n; };
    const mach = [], M = this.mult('mach'), T = BUILD.tower; let litres0 = 0, cash0 = 0;
    for (const [i, b] of this.b) {
      const B = BUILD[b.t]; if (b.t === 'station' || b.t === 'pole' || SOURCE(b.t)) continue;
      if (b.t === 'pipe') { const n = b.net = net('n' + i); n.pipe = true; n.len++; if (b.big) n.thick++; continue; }
      if (b.t === 'belt') { b.load = 0; b.v = 0; continue; }
      const e = b.e = { i, b, in: 0, v: 0, cap: 0, outs: [], bl: 1, src: false, s: '' }; b.pf = !B.kw || b.free ? 1 : b.grid.f;
      if (b.t === 'camel') { // pendelt zwischen Ausleerstation und nächstem Wasser
        const to = this.nextWet(i, b), d = to < 0 ? 0 : dist(i, to); e.src = true; e.v = 1; e.full = CAMEL.load * this.mult('hump') / (2 * d / (CAMEL.speed * this.mult('camel')) + CAMEL.stop); e.q = to >= 0 && this.nearSink(i) ? e.full : 0; e.s = to < 0 ? 'dry' : e.q ? 'ok' : 'nostation'; litres0 += e.q; cash0 += e.q; continue;
      }
      const out = (k, w) => { const s = { e, w, lim: 1, n: net(k + i) }; e.outs.push(s); s.n.src.push(s); };
      if (PUMPS[b.t]) { e.src = true; e.v = 1; e.wet = this.nextWet(i, b) >= 0; e.full = B.rate * this.mult('pump') * this.mult('turbo'); e.cap = e.wet ? e.full * b.pf : 0; out('n', 1); }
      else {
        e.full = B.rate * (B.kw ? M : this.mult('pipe')); e.cap = e.full * b.pf; e.inNet = net('i' + i); e.inNet.sink.push(e); e.v = b.t === 'tower' ? b.wv : 0;
        if (b.t === 'valve') { const q = SPLITS[b.m | 0]; out('o', q[1]); out('p', q[2]); out('r', q[3]); } else if (b.t !== 'bottle') out('o', 1); else e.path = this.beltPath(i, b.d);
      }
      mach.push(e);
    }
    for (const p of toOffice) net(p).office = true;
    for (const n of nets.values()) n.cap = PIPE_CAP * this.mult('pipe') * (1 + (MAIN - 1) * n.thick / (n.len || 1)); const beltCap = BELT_CAP * M;
    const lim = e => e.outs.length ? Math.min(1, e.outs.reduce((a, s) => a + s.w * s.lim, 0) / (e.sum ??= e.outs.reduce((a, s) => a + s.w, 0))) : e.bl;
    const give = e => e.src ? e.cap * lim(e) : e.b.t === 'tower' ? (e.b.on ? e.cap : Math.min(e.in, e.cap)) * lim(e) : e.in; // was hinten herauskommt
    const amount = s => { const q = give(s.e); if (s.e.outs.length === 1) return q; let a = 0; for (const o of s.e.outs) a += o.w * o.lim; return a > 0 ? q * s.w * s.lim / a : 0; };
    const want = e => e.b.t !== 'tower' ? e.cap * lim(e) : !e.b.brim ? e.cap : give(e);
    let litres = 0, cash = 0, salt = 0;
    for (let it = 0; it < 80; it++) {
      litres = litres0; cash = cash0; let change = 0; for (const e of mach) e.next = 0; for (const b of this.b.values()) if (b.t === 'belt') { b.load = 0; b.v = 0; }
      for (const n of nets.values()) {
        let f = 0, val = 0; for (const s of n.src) { const q = amount(s); f += q; val += q * this.outValue(s.e); } n.v = f > 0 ? val / f : 0;
        const room = n.pipe ? Math.min(f, n.cap) : f; let took = 0; const w = n.sink.reduce((a, e) => a + want(e), 0), share = w > 0 ? Math.min(1, room / w) : 0;
        for (const e of n.sink) { e.next = want(e) * share; e.v = n.v; took += e.next; }
        if (n.office) { const rest = room - took; took += rest; cash += rest * n.v; }
        n.f = took; n.over = f > n.cap && n.pipe;
        if (f > 1e-9 && took < f * .999) for (const s of n.src) { const l = s.lim * Math.max(0, took / f); change = Math.max(change, s.lim - l); s.lim = l; }
      }
      for (const e of mach) if (!e.src) { change = Math.max(change, Math.abs(e.in - e.next) / (e.cap || 1)); e.in = e.next; }
      for (const e of mach) if (e.b.t === 'bottle') {
        if (!e.path) { if (e.bl) change = 1; e.bl = 0; e.in = 0; continue; }
        for (const k of e.path) { const b = this.b.get(k); b.v = (b.v * b.load + e.in * this.outValue(e)) / (b.load + e.in || 1); b.load += e.in; } cash += e.in * this.outValue(e);
      }
      for (const e of mach) if (e.b.t === 'bottle' && e.path) { const top = Math.max(0, ...e.path.map(k => this.b.get(k).load)); if (top > beltCap * 1.001) { e.bl *= beltCap / top; change = 1; } }
      if (change < .002 && it > 3) break;
    }
    for (const e of mach) {
      const b = e.b, B = BUILD[b.t], q = e.q = e.src ? give(e) : e.in, off = B.kw && !b.free && b.pf < .01; if (e.src) litres += q; if (B.salt && e.v >= B.from * .97) salt += q * B.salt * this.mult('salt');
      if (b.t === 'tower') { const o = give(e); b.in = e.in; b.p = e.in - o; e.q = Math.max(e.in, o); }
      const weak = B.kw && !b.free && b.pf < .97;
      if (e.src) e.s = !e.wet ? 'dry' : off ? 'nopower' : !e.outs[0].n.pipe && !e.outs[0].n.sink.length && !e.outs[0].n.office ? 'nopipe' : q < e.cap * .01 ? 'blocked' : weak ? 'weak' : q < e.cap * .97 ? (e.outs[0].n.over ? 'pipecap' : 'slow') : 'ok';
      else if (off) e.s = 'nopower'; else if (b.t === 'bottle' && !e.path) e.s = 'nobelt';
      else if (b.t === 'tower') e.s = b.brim ? 'full' : b.p > .01 ? 'fill' : b.p < -.01 ? 'flow' : e.q > .01 ? 'ok' : 'noinput';
      else if (q < e.cap * .01) e.s = lim(e) < .01 ? 'blocked' : 'noinput';
      else e.s = B.from && e.outs.some(o => o.n === e.inNet) ? 'loop' : B.from && e.v < B.from * .97 ? 'dirty' : weak ? 'weak' : q > e.cap * .97 ? 'full' : 'ok';
    }
    for (const n of nets.values()) if (n.f < .005) { // Warum steht das Wasser? Damit man die Stelle findet, an der es hakt
      const live = n.src.some(s => s.e.src ? s.e.cap > 0 : give(s.e) > .005), S = n.sink.map(e => e.s);
      n.s = !n.src.length ? 'nosrc' : !live && !n.src.some(s => s.e.s === 'blocked') ? 'srcoff' : !n.sink.length && !n.office ? 'open' : S.includes('nopower') ? 'nextpower' : S.includes('nobelt') ? 'nextbelt' : 'nextout';
    }
    for (const e of mach) if (e.src && e.s === 'blocked') e.s = e.outs[0].n.s || 'blocked';
    this.flow = { litres, cash: cash + salt, salt };
  }
  outValue(e) { // Wert pro Liter hinter einer Maschine. Ohne die nötige Vorstufe ändert sie nichts
    const b = BUILD[e.b.t]; if (e.src) return 1; if (e.b.t === 'bottle') return e.v * b.times * this.mult('label'); if (e.b.t === 'valve') return e.v; if (e.b.t === 'tower') return e.b.on ? e.b.wv : e.v;
    return e.v >= b.from * .97 ? Math.max(e.v, b.value) : e.v;
  }
  nearSink(i) { const { dist, OFFICE } = this.g; if (dist(i, OFFICE) < CAMEL.near) return true; for (const [j, b] of this.b) if (b.t === 'station' && dist(i, j) < CAMEL.near - 2) return true; return false; }
  isSink(j) { return this.g.isOffice(j) || this.b.get(j)?.t === 'station'; }
  beltNext(i) { // Ziel eines Bandes: Feldindex, 'office' oder null
    const { NB, BACK } = this.g, d = this.b.get(i).d, j = NB[i * 4 + d]; if (this.isSink(j)) return 'office';
    const n = this.b.get(j); return n && n.t === 'belt' && n.d !== BACK[i * 4 + d] ? j : null;
  }
  beltPath(i, d) {
    const { NB, BACK } = this.g; let k = NB[i * 4 + d]; if (this.isSink(k)) return [];
    const first = this.b.get(k), path = [], seen = new Set();
    if (!first || first.t !== 'belt' || first.d === BACK[i * 4 + d]) return null;
    while (k !== 'office') { if (k == null || seen.has(k)) return null; seen.add(k); path.push(k); k = this.beltNext(k); }
    return path;
  }

  // ---------- Zeit
  nearStation(c) { const { dist, OFFICE } = this.g; if (dist(c, OFFICE) < DUMP_REACH) return true; for (const [i, b] of this.b) if (b.t === 'station' && dist(c, i) < DUMP_REACH - 2) return true; return false; }
  tick(dt) {
    if (this.done) { if (this.dirty) this.solve(); return; }
    this.time += dt; const price = this.mult('price'); let cash = 0;
    for (const [pid, p] of this.players) {
      const g = this.me(pid), c = p.c ?? this.g.START;
      if ((g.m > 0 || g.p > 0) && this.nearStation(c)) { // ausleeren
        for (const [k, cap] of [['m', holds(g)], ['p', PAILS[g.pail].v]]) { const o = Math.min(g[k], cap / DUMP * dt); g[k] -= o; if (g[k] < 1e-6) g[k] = 0; cash += o * price; }
      } else if (p.use && p.t >= 0 && this.wet(p.t) && this.g.dist(c, p.t) < ARM) {
        if (p.use === 1) g.m += this.sink(Math.min(STRAWS[g.straw].v * skill(g, 'suck') * dt, holds(g) - g.m));
        else g.p += this.sink(Math.min(PAILS[g.pail].v / SCOOP * dt, PAILS[g.pail].v - g.p));
      }
    }
    cash += this.plant(dt) * price;
    this.money += cash; this.earned += cash;
    const z = GOALS[this.goal]; if (z && z.get(this) >= z.n) { const r = Math.round(Math.max(z.min, cashNow(this) * 120)); this.goal++; this.money += r; this.events.push({ k: 'goal', n: z.text, r }); }
    if (this.left <= 0) { this.done = true; this.dirty = true; this.events.push({ k: 'done' }); }
  }
  plant(dt) { // lässt die Anlage laufen und liefert den Ertrag zum Grundpreis. Rechnet genau bis zum nächsten Ereignis, etwa leere Batterie oder neues Wetter
    let cash = 0;
    while (dt > 1e-9) {
      if (this.dirty) this.solve(); const s = Math.min(dt, Math.max(.05, this.until)); dt -= s; this.until -= s; if (this.until <= 1e-9) this.dirty = true;
      const want = this.flow.litres * s, got = want > 0 ? this.sink(want) : 0; cash += this.flow.cash * s * (want > 0 ? got / want : 1);
      for (const b of this.store) { const max = b.t === 'tower' ? BUILD.tower.hold : BUILD[b.t].store; if (b.t === 'tower' && b.in > 0) b.wv = (b.w * b.wv + b.in * s * b.e.v) / (b.w + b.in * s); b.w = Math.max(0, Math.min(max, b.w + b.p * s)); if (b.w < 1e-6) b.w = 0; if (b.w > max - 1e-6) b.w = max; }
      for (const b of this.takers) if (b.to >= 0 && !this.wet(b.to)) { this.dirty = true; break; }
      if (this.left <= 0) break;
    }
    return cash;
  }
  // Niemand da: Die Welt steht still. Nachgerechnet wird nichts, auch der Tag geht nicht weiter

  // ---------- Aktionen. Eingaben gelten als nicht vertrauenswürdig.
  act(pid, m, who = '') {
    if (!m || typeof m !== 'object') return 'Ungültig';
    if (m.n > 1 && ['skill', 'up', 'part'].includes(m.a)) { // mehrere auf einmal, so viele das Geld hergibt
      let e = '', k = 0; const from = this.events.length; for (; k < Math.min(100, m.n); k++) { e = this.act(pid, { ...m, n: 1 }, who); if (e) break; } if (this.events.length > from + 1) this.events.length = from + 1; return k ? '' : e;
    }
    const p = this.players.get(pid), g = this.me(pid), { R, CELLS, cellAt } = this.g, cell = v => Number.isInteger(v) && v >= 0 && v < CELLS;
    const pay = (c, n) => { if (c === Infinity) return 'Mehr geht nicht'; if (this.money < c) return 'Zu teuer'; this.money -= c; if (n) this.events.push({ k: 'buy', who, n }); return ''; };
    if (m.a === 'pos') {
      if (p && vec(m.p, R + 60) && vec(m.f, 1.01) && Math.hypot(...m.p) > R - DEPTH - 5 && [0, 1, 2].includes(m.u) && (m.t === -1 || cell(m.t))) Object.assign(p, { p: m.p, f: m.f, use: m.u, t: m.t, c: cellAt(...m.p) });
      return '';
    }
    if (m.a === 'gear') {
      if (!Object.hasOwn(GEAR, m.id)) return 'Ungültig'; const t = GEAR[m.id][g[m.id] + 1]; if (!t) return 'Mehr geht nicht';
      const e = pay(t.cost * this.crew, t.name); if (!e) g[m.id]++; return e;
    }
    if (m.a === 'skill') {
      if (!Object.hasOwn(SKILL, m.id)) return 'Ungültig'; const e = pay(stepCost(SKILL[m.id], g.sk[m.id] | 0) * this.crew); if (!e) g.sk[m.id] = (g.sk[m.id] | 0) + 1; return e;
    }
    if (m.a === 'up') {
      if (!Object.hasOwn(UP, m.id) || !this.open(UP[m.id].at)) return 'Noch nicht freigeschaltet';
      const e = pay(stepCost(UP[m.id], this.up[m.id]), UP[m.id].name); if (!e) { this.up[m.id]++; this.dirty = true; } return e;
    }
    if (m.a === 'part') { // Bauteile kaufen
      if (!Object.hasOwn(BUILD, m.t) || BUILD[m.t].meter || !this.open(BUILD[m.t].at)) return 'Noch nicht freigeschaltet';
      const n = BUILD[m.t].pack, e = pay(this.cost(m.t) * n); if (!e) g.inv[m.t] = (g.inv[m.t] | 0) + n; return e;
    }
    if (m.a === 'sell') { // zurückgeben, zum vollen Preis
      if (!Object.hasOwn(BUILD, m.t) || !(g.inv[m.t] > 0)) return 'Davon hast du nichts';
      const n = Math.min(BUILD[m.t].pack, g.inv[m.t]); this.money += this.cost(m.t, this.count(m.t) - 1) * n; g.inv[m.t] -= n; return '';
    }
    if (m.a === 'build') {
      if (!Object.hasOwn(BUILD, m.t) || !cell(m.i) || ![0, 1, 2, 3].includes(m.d)) return 'Ungültig';
      const why = this.canBuild(m.t, m.i, pid); if (why) return why;
      if (BUILD[m.t].meter) this.money -= BUILD[m.t].cost; else g.inv[m.t]--; this.b.set(m.i, m.t === 'main' ? { t: 'pipe', d: m.d, big: 1 } : { t: m.t, d: m.d }); this.dirty = true; this.wired = false; return '';
    }
    if (m.a === 'line') { // gezogenes Rohr oder Band: p ist der Weg, Feld für Feld
      const B = Object.hasOwn(BUILD, m.t) && BUILD[m.t], P = m.p, thick = m.t === 'main', old = i => thick && this.b.get(i)?.t === 'pipe' && !this.b.get(i).big, { NB, BACK } = this.g; if (!B || !B.meter || !Array.isArray(P) || !P.length || P.length > 200 || !P.every(cell)) return 'Ungültig';
      const to = P.map((i, k) => k < P.length - 1 ? [0, 1, 2, 3].find(s => NB[i * 4 + s] === P[k + 1]) : -1); if (to.includes(undefined)) return 'Ungültig'; if (P.length > 1) to[P.length - 1] = (BACK[P.at(-2) * 4 + to.at(-2)] + 2) % 4; else to[0] = [0, 1, 2, 3].includes(m.d) ? m.d : 0;
      if (!this.open(B.at)) return 'Noch nicht freigeschaltet'; if (P.filter(i => !this.b.has(i) || old(i)).length * B.cost > this.money) return 'Zu teuer';
      for (let k = 0; k < P.length; k++) { const b = this.b.get(P[k]); if (old(P[k])) { b.big = 1; this.money -= B.cost; this.dirty = true; } if (b && b.t === (thick ? 'pipe' : m.t)) { if (k < P.length - 1) { b.d = to[k]; this.dirty = true; } continue; } const e = this.act(pid, { a: 'build', t: m.t, i: P[k], d: to[k] }, who); if (e) return e; } return '';
    }
    if (m.a === 'remove' || m.a === 'turn') {
      if (!cell(m.i)) return 'Ungültig'; const b = this.b.get(m.i); if (!b) return 'Hier steht nichts';
      if (m.a === 'remove') { this.wired = false; this.b.delete(m.i); if (BUILD[b.t].meter) this.money += BUILD[b.big ? 'main' : b.t].cost; else g.inv[b.t] = (g.inv[b.t] | 0) + 1; } else b.d = [0, 1, 2, 3].includes(m.d) ? m.d : (b.d + 1) % 4;
      this.dirty = true; return '';
    }
    if (m.a === 'split') { const b = cell(m.i) && this.b.get(m.i); if (!b || b.t !== 'valve') return 'Hier steht kein Ventil'; b.m = ((b.m | 0) + 1) % SPLITS.length; this.dirty = true; return ''; }
    return 'Ungültig';
  }
  canBuild(t, i, pid) {
    if (this.g.isOffice(i)) return 'Hier steht schon die Ausleerstation'; if (this.b.has(i)) return 'Feld ist belegt'; if (this.wet(i)) return 'Noch unter Wasser';
    if (BUILD[t].meter) return this.money < BUILD[t].cost ? 'Zu teuer' : this.open(BUILD[t].at) ? '' : 'Noch nicht freigeschaltet';
    if (!(this.me(pid).inv[t] > 0)) return `Nichts mehr im Inventar. Drück E und kauf: ${BUILD[t].name}`;
    if (PUMPS[t] && this.nextWet(i, { t }) < 0) return 'Kein Wasser in Reichweite'; if (t === 'camel' && !this.nearSink(i)) return 'Kamele brauchen eine Ausleerstation in der Nähe';
    return '';
  }
  layout() { // alles, was der Client zum Zeichnen der Anlage braucht: Feld, Sorte, Richtung, Menge, Wert, Zustand, Höchstmenge, Schlauchziel, Füllstand
    const r = v => Math.round(v * 100) / 100;
    return [...this.b].map(([i, b]) => b.t === 'station' || b.t === 'pole' ? [i, b.t, b.d, 0, 0, 'ok', 0] : b.t === 'pipe' ? [i, b.t, b.d, r(b.net.f), r(b.net.v), b.net.over ? 'pipecap' : b.net.s || 'ok', r(b.net.cap), -1, b.big ? 2 : 1]
      : b.t === 'belt' ? [i, b.t, b.d, r(b.load), r(b.v), this.beltNext(i) == null ? 'end' : 'ok', r(BELT_CAP * this.mult('mach'))]
      : SOURCE(b.t) ? [i, b.t, b.d, r(BUILD[b.t].gen ? b.now : b.p), 0, b.s, r(BUILD[b.t].gen ? BUILD[b.t].gen * this.mult('power') : BUILD[b.t].power), -1, BUILD[b.t].store ? r(b.w / BUILD[b.t].store) : 0]
      : [i, b.t, b.d, r(b.e.q), r(this.outValue(b.e)), b.e.s, r(b.e.full), b.to ?? -1, b.t === 'tower' ? r(b.w / BUILD.tower.hold) : b.t === 'valve' ? b.m | 0 : b.free ? -1 : r(b.pf ?? 1)]);
  }
  state() { return { crew: this.crew, size: this.size, money: this.money, earned: this.earned, left: this.left, share: this.share, level: this.level, time: this.time, done: this.done, goal: this.goal, aim: GOALS[this.goal] ? GOALS[this.goal].get(this) : 0, up: this.up, cash: this.flow.cash * this.mult('price'), litres: this.flow.litres, gen: this.flow.gen, draw: this.flow.draw, need: this.flow.need, salt: this.flow.salt * this.mult('price'), n: Object.fromEntries(Object.keys(BUILD).map(t => [t, this.count(t)])) }; }
  save(now = Date.now()) { const { crew, all, money, earned, time, drained, done, up, gear } = this; return { v: 5, goal: this.goal, size: this.size, crew, all, last: now, money, earned, time, drained, done, up, gear, b: [...this.b].map(([i, b]) => { const x = {}; if (b.w > 0) { x.w = b.w; if (b.t === 'tower') x.wv = b.wv; } if (b.m) x.m = b.m; if (b.free) x.free = 1; if (b.big) x.big = 1; return Object.keys(x).length ? [i, b.t, b.d, x] : [i, b.t, b.d]; }) }; }
}
