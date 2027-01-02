# Ozean leer
3D-Incremental-Game im Browser: den Ozean einer kleinen Erdkugel leer trinken, allein oder mit bis zu 16 Freunden per Link.

Beim Anlegen einer Welt wählt man, für wie viele Leute sie gedacht ist. Davon hängen Größe der Kugel und Wassermenge ab; eine Welt dauert rund 10 Stunden. Das Wasser hat einen einzigen Spiegel, der überall gleich sinkt. Gespielt wird mit Maus und Tastatur oder am Handy mit Steuerknüppel und Fingern.

- `npm install && npm start` startet den Mehrspieler-Server auf http://localhost:3000. Jeder neue Aufruf legt eine Welt an; der Link mit `?w=…` führt Freunde hinein.
- `npm test` prüft Regeln und Server, `npm run tempo` schätzt die Spieldauer je Spielerzahl.
- Bilder und Proben im echten Browser: `node test/shot.mjs <Ordner>` (Computer), `test/handy.mjs` (Handy), `test/duo.mjs` (zwei Spieler).
- `public/` allein ist die Solo-Version (Stand liegt im Browser).

| Datei | Inhalt |
|---|---|
| `public/sim.js` | Spielregeln und alle Zahlen, gemeinsam für Server und Solo |
| `public/stil.js` | Treibgut-Baukasten: Farben, Oberflächen, Bretter, Seile, Fässer |
| `public/modelle.js` | Alle Modelle: Maschinen, Bude, Strohhalme, Eimer, Figur, Pflanzen, Fundsachen |
| `public/ausbau.js` | Ausbaustufen 0 bis 10 an Maschinen, Rohren, Schläuchen und Kamelen, dazu die Großpumpe (`MAKE.big`) |
| `public/bilder.js` | Bilder für Laden und Inventar aus den 3D-Modellen, eigene Modelle für Skills und Upgrades (`OWN`), Holz- und Blechmuster |
| `public/natur.js` | Sand, Meer, Himmel, Wolken und Tageszeit |
| `public/bild.js` | Nachbearbeitung: Leuchten, Sonnenstrahlen, Schatten in Ecken, Bewegungsunschärfe |
| `public/kamera.js` | Kamerabewegung beim Laufen, Landen, Schwimmen |
| `public/tauchen.js` | Schwebeteilchen und Luftblasen unter Wasser |
| `public/globe.js` | Erdkugel: Felder, Nachbarn, Gelände |
| `public/client.js` | 3D-Darstellung, Steuerung, Oberfläche |
| `public/sound.js`, `public/sounds/` | Geräusche, alle CC0 |
| `server.js` | Welten, Mitspieler, Speichern |

## Neues Modell im Treibgut-Look
1. In `public/modelle.js` aus den Teilen von `stil.js` eine Gruppe bauen, zum Beispiel `group(deck(1), barrel(M.blue, .3), box(1, .1, .2, wood(2), 0, 1, 0))`. Maße in Metern. Die Farben stehen als `M` in `stil.js`.
2. Maschinen kommen unter ihrem Namen aus `sim.js` in `MAKE`: Feld 2 x 2 m, Ausgang nach -z, Eingang bei +z. Inventarbild, Hand und Spiel benutzen dasselbe Modell.
3. Was sich bewegt, kommt als eigene Gruppe in `g.userData`, seine Bewegung unter demselben Namen in `MOVE`.
4. Keine durchsichtigen Teile und keine eigenen Bilder: `bake()` macht aus allem ein einziges Netz. Richtwert: nah höchstens 6.000 Dreiecke, fern unter 1.500. Die ferne Fassung entsteht von selbst aus demselben Code (`detail.hi = false`).

## Updaten
1. Jeder Push auf `main` aktualisiert die [Testseite](https://nilsgerritzmann.github.io/drinktheocean/) (Solo-Version, eigener Spielstand im Browser).
2. Passt alles: [Live stellen](https://github.com/nilsgerritzmann/drinktheocean/actions/workflows/live.yml), "Run workflow" klicken. Das schiebt den Stand nach `live`, und Railway bringt ihn ins [Online-Spiel](https://drinktheocean-production.up.railway.app). Spielstände bleiben, solange sich die Kugel nicht ändert.

## Online stellen
Ein Node-Prozess mit WebSockets und einem dauerhaften Ordner. Ist niemand da, darf der Server schlafen: Die Welt ist gespeichert und wird beim nächsten Besuch nachgerechnet.

### Railway (Empfehlung, kostenlos ohne Kreditkarte; Stand 1.1.2027)
1. Auf railway.com mit GitHub anmelden.
2. New Project, GitHub repo, dieses Repo wählen. Das `Dockerfile` wird erkannt.
3. Rechtsklick auf den Dienst, Attach Volume, Mount Path `/data`. Den Ordner findet der Server von selbst.
4. Settings, Networking, Generate Domain.
5. Adresse öffnen, Namen eingeben, im Laden "Link kopieren" und verschicken.

Der Gratis-Tarif hat 0,5 GB RAM, 0,5 GB Speicher und 5 $ Nutzung im Monat. Nach 5 bis 10 Minuten ohne Spieler schläft der Server und wacht beim nächsten Aufruf auf. Im Dienst unter Settings, Source ist der Branch `live` mit Auto-Deploy eingestellt.

### Anderswo
Jeder Anbieter mit Docker geht. `PORT` und `DATA_DIR` (dauerhafter Ordner) kommen aus der Umgebung, `/health` antwortet mit `ok`. Nur eine Instanz laufen lassen, die Welten liegen im Speicher dieses Prozesses. Render kostenlos taugt nicht, weil dort kein dauerhafter Speicher dabei ist.
