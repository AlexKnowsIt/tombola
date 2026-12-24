# Tombola Napoletana

Tombola für zu Hause im Browser, mit den Begriffen der neapolitanischen Smorfia, italienischer Ansage und mehreren Spielern gleichzeitig.

## Spielen

1. Eine Person gibt ihren Namen ein und wählt **Neuen Raum öffnen**.
2. Sie teilt den Link oder den fünfstelligen Code.
3. Alle suchen sich eine Karte aus oder gestalten eine eigene (Zahlen, Farbe, Motiv).
4. Der Gastgeber startet und zieht die Zahlen, einzeln oder automatisch.

Treffer werden automatisch markiert. Punkte bekommt, wer zuerst Ambo (2), Terno (3), Quaterna (4), Cinquina (5) oder Tombola (15) schafft. Bei Gleichstand punkten alle Gewinner. Die Punkte laufen über mehrere Runden weiter.

Die Ansage nutzt die italienische Stimme des Geräts. Beim Gastgeber ist sie an, bei allen anderen zuerst aus, damit im selben Raum nicht alle Handys durcheinanderreden.

## Technik

Statische Dateien ohne Build-Schritt. Das Gerät des Gastgebers führt den Spielstand, die anderen verbinden sich per WebRTC ([PeerJS](https://peerjs.com), Version 1.5.5 in `vendor/`). Zum Verbindungsaufbau dient der öffentliche PeerJS-Server, darum ist Internet nötig. Einen eigenen Spielserver gibt es nicht.

- Lokal starten: `python3 -m http.server 8000`
- Regeln testen: `node test.mjs`
- Veröffentlichen: beliebiger statischer Webspace, zum Beispiel GitHub Pages (Settings → Pages → Deploy from a branch)
