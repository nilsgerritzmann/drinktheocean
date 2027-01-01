# Ozean leer
3D-Incremental-Game im Browser: den Ozean leer trinken, allein oder mit bis zu 16 Freunden per Link.

- `npm install && npm start` startet den Mehrspieler-Server auf http://localhost:3000. Jeder neue Aufruf legt eine Welt an; der Link mit `?w=…` führt Freunde hinein.
- `npm test` prüft Regeln und Server, `npm run tempo` schätzt die Spieldauer.
- `public/` allein ist die Solo-Version (Stand liegt im Browser).

| Datei | Inhalt |
|---|---|
| `public/sim.js` | Spielregeln und alle Zahlen, gemeinsam für Server und Solo |
| `public/client.js` | 3D-Darstellung, Steuerung, Oberfläche |
| `server.js` | Welten, Mitspieler, Speichern |

Hosting: ein Node-Prozess (ab Version 20) mit WebSockets und dauerhaftem Speicher für `DATA_DIR`. `PORT` und `DATA_DIR` kommen aus der Umgebung. Ist niemand da, wird eine Welt gespeichert und beim nächsten Besuch nachgerechnet.
