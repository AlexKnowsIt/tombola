# Tombola Napoletana

Die neapolitanische Weihnachtstombola für den Browser: Panariello schütteln, Bohnen legen, Ambo rufen. Kostenlos, ohne Anmeldung, für iPhone, Laptop und Fernseher.

## So lässt sich spielen

- **Tisch eröffnen:** Eine Person ist Gastgeber, alle anderen scannen den QR-Code oder tippen den Raumcode ein.
- **Gegen die Famiglia:** allein gegen Nonna Carmela, Zio Gennaro und Cugina Titina. Sie lassen sich auch an jeden Tisch dazusetzen.
- **Echte Karten:** Die App zieht, liest vor und führt das Cartellone. Passende Karten druckt sie als vollständige Serien (6 Karten, jede Zahl genau einmal).
- **Großer Bildschirm:** In der Lobby „Nur zuschauen“ einschalten, dann zeigt das Gerät Cartellone und Panariello.

## Sprachen

Italienisch, Deutsch und Englisch. Jedes Gerät folgt seiner eigenen Sprache und lässt sich auf der Startseite oder in den Einstellungen umstellen, auch mitten im Spiel und unterschiedlich am selben Tisch. Die Ansage bleibt neapolitanisch.

## Regeln

Karten kosten Schokotaler, daraus entsteht der Topf für Ambo, Terno, Quaterna, Cinquina und Tombola (auf Wunsch auch Tombolino). Im klassischen Modus deckt jeder selbst ab und ruft selbst. Nach einem richtigen Ruf dürfen andere fünf Sekunden lang mitrufen und teilen. Ein falscher Ruf kostet 5 Taler und bringt eine Pernacchia. Im gemütlichen Modus übernimmt die App Abdecken und Rufen.

## Veröffentlichen

Statische Dateien, kein Build-Schritt. Bei GitHub Pages: Settings → Pages → Deploy from a branch → `main`, Ordner `/ (root)`. Auf einem eigenen Server reicht ein beliebiger Webserver mit HTTPS. Bei anderer Adresse als `alexknowsit.github.io/tombola` die Zeile `og:image` in `index.html` anpassen.

Die Geräte verbinden sich direkt per WebRTC, der Gastgeber führt den Spielstand. Zum Kennenlernen der Geräte dient der öffentliche PeerJS-Server. Wer unabhängig sein will, startet `npx peer --port 9000` auf einem eigenen Server und trägt ihn in `config.js` ein.

## Entwickeln

- Starten: `python3 -m http.server 8000`
- Regeln prüfen: `node test.mjs`
- Ansage neu erzeugen: `tools/make-voice.py`

| Datei | Aufgabe |
|---|---|
| `js/game.js` | Regeln, Karten, Serien (ohne Browser) |
| `js/host.js` | Spielleitung beim Gastgeber, Mitspieler der Famiglia |
| `js/net.js` | Verbindungen und Wiederverbinden |
| `js/app.js` | Zustand dieses Geräts, Reaktion auf Ereignisse |
| `js/ui.js` | Oberfläche |
| `js/i18n.js`, `js/lang/` | Sprachen. Die deutschen Texte sind die Schlüssel, `node test.mjs` meldet fehlende Übersetzungen |
| `js/basket.js`, `js/party.js`, `js/scene.js` | Panariello, Schnee und Konfetti, Winterbild |
| `js/audio.js`, `js/smorfia.js` | Ansage und Klänge, die 90 Begriffe |

Nach Änderungen an Stimme oder Schriften `CACHE` in `sw.js` hochzählen. Fremde Bestandteile: `vendor/LICENSES.md`.
