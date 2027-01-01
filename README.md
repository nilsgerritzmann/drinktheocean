# Ozean leer
3D-Incremental-Game im Browser: den Ozean einer kleinen Erdkugel leer trinken, allein oder mit bis zu 16 Freunden per Link.

- `npm install && npm start` startet den Mehrspieler-Server auf http://localhost:3000. Jeder neue Aufruf legt eine Welt an; der Link mit `?w=…` führt Freunde hinein.
- `npm test` prüft Regeln und Server, `npm run tempo` schätzt die Spieldauer.
- `public/` allein ist die Solo-Version (Stand liegt im Browser).

| Datei | Inhalt |
|---|---|
| `public/sim.js` | Spielregeln und alle Zahlen, gemeinsam für Server und Solo |
| `public/globe.js` | Erdkugel: Felder, Nachbarn, Gelände |
| `public/client.js` | 3D-Darstellung, Steuerung, Oberfläche |
| `server.js` | Welten, Mitspieler, Speichern |

## Online stellen
Ein Node-Prozess mit WebSockets und einem dauerhaften Ordner. Ist niemand da, darf der Server schlafen: Die Welt ist gespeichert und wird beim nächsten Besuch nachgerechnet.

### Railway (Empfehlung, kostenlos ohne Kreditkarte; Stand 1.1.2027)
1. Auf railway.com mit GitHub anmelden.
2. New Project, GitHub repo, dieses Repo wählen. Das `Dockerfile` wird erkannt.
3. Rechtsklick auf den Dienst, Attach Volume, Mount Path `/data`. Den Ordner findet der Server von selbst.
4. Settings, Networking, Generate Domain.
5. Adresse öffnen, Namen eingeben, im Laden "Link kopieren" und verschicken.

Der Gratis-Tarif hat 0,5 GB RAM, 0,5 GB Speicher und 5 $ Nutzung im Monat. Nach 5 bis 10 Minuten ohne Spieler schläft der Server und wacht beim nächsten Aufruf auf. Jeder Push ins Repo aktualisiert das Spiel, Spielstände bleiben.

### Anderswo
Jeder Anbieter mit Docker geht. `PORT` und `DATA_DIR` (dauerhafter Ordner) kommen aus der Umgebung, `/health` antwortet mit `ok`. Nur eine Instanz laufen lassen, die Welten liegen im Speicher dieses Prozesses. Render kostenlos taugt nicht, weil dort kein dauerhafter Speicher dabei ist.
