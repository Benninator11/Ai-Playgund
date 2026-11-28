# AI Playground – KI-Insel

<p align="center">
  <strong>Eine interaktive 3D-Insel mit einer autonom agierenden KI und Multiplayer-Modus.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-orange?logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/Three.js-r128-black?logo=threedotjs" alt="Three.js">
  <img src="https://img.shields.io/badge/PeerJS-1.5.4-blue" alt="PeerJS">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License">
</p>

## Über das Projekt

**AI Playground** ist eine kleine 3D-Spielwelt direkt im Browser. Im Mittelpunkt steht ein autonomer KI-Roboter, der eine Insel erkundet, Objekte entdeckt und mit seiner Umgebung interagiert. Du kannst die Welt beobachten, selbst durch sie fliegen, Gegenstände platzieren und mit anderen Spielern gemeinsam spielen.

Die Insel wird mit [Three.js](https://threejs.org/) dargestellt. Für den Multiplayer verwendet das Projekt [PeerJS](https://peerjs.com/) und WebRTC.

## Funktionen

### 3D-Spielwelt
- Begehbare Insel mit Bäumen, Felsen, Ruinen und einem Teich
- Holzbrücke, animiertes Wasser, Wolken und Partikeleffekte
- Dynamische Beleuchtung und Schatten

### Autonome KI
- Erkundet die Insel selbstständig
- Erkennt Objekte in ihrer Umgebung und bewegt sich zu interessanten Punkten
- Nutzt A*-Wegfindung mit Kollisionsprüfung und geglätteten Wegen
- Kann Hindernisse umgehen und bei Problemen einen neuen Weg suchen
- Interagiert mit Münzen, Sprungpads, Lagerfeuern und Kisten

### Ausrüstung und platzierbare Objekte
- **Jetpack:** Die KI kann schwebend unterwegs sein
- **Speed-Boots:** Erhöhen die Bewegungsgeschwindigkeit
- **Zauberhut:** Zusätzliche kosmetische Ausrüstung
- **Sprungpad, Lagerfeuer, Holzkiste und Goldmünze:** Direkt in der Welt platzieren
- KI zurücksetzen oder platzierte Objekte entfernen

### Kamera und Steuerung
- Freie Kamera zum Erkunden der Insel
- Kamera-Modus, der der KI folgt
- Flugsteuerung mit Tastatur und Maus
- HUD ein- und ausblenden

### Multiplayer
- Einen Raum erstellen und die Host-ID teilen
- Mit einer Host-ID einem Raum beitreten
- Spieler werden in der Welt als Drohnen dargestellt
- Synchronisierung der KI, der platzierten Objekte und der Spielerpositionen
- Bis zu 7 beitretende Clients pro Host

## Starten

Das Projekt benötigt keinen Build-Schritt und keine Installation von npm-Paketen.

1. Repository herunterladen oder klonen.
2. Die Datei `index.html` in einem aktuellen Browser öffnen.

Für zuverlässigere Browser-Funktionen und den Multiplayer empfiehlt sich, das Projekt über einen lokalen Webserver oder eine Website aufzurufen.

### Lokal über einen Webserver

Mit Python kannst du im Projektordner beispielsweise folgenden Befehl ausführen:

```bash
python3 -m http.server 8000
```

Danach im Browser öffnen:

```text
http://localhost:8000
```

## Steuerung

| Aktion | Steuerung |
| --- | --- |
| Kamera bewegen / fliegen | W, A, S, D oder Pfeiltasten |
| Nach oben fliegen | Leertaste |
| Nach unten fliegen | Shift |
| Umschauen | Rechte Maustaste halten und Maus bewegen |
| Ausgewähltes Objekt platzieren | Linksklick auf die Insel |
| HUD ein-/ausblenden | H |

Die Kamera kann außerdem zwischen freier Ansicht und KI-Verfolgung umgeschaltet werden. Die Ausrüstung und die platzierbaren Objekte lassen sich über die beiden Bedienfelder auswählen.

## Verwendete Technologien

| Technologie | Verwendung |
| --- | --- |
| HTML5 | Grundstruktur der Anwendung |
| CSS | Benutzeroberfläche und Layout |
| JavaScript | Spiel- und KI-Logik |
| Three.js r128 | 3D-Grafik und Animationen |
| PeerJS 1.5.4 | Peer-to-Peer-Multiplayer über WebRTC |

Three.js und PeerJS werden direkt über externe CDNs geladen. Deshalb ist beim Start eine Internetverbindung erforderlich.

## Hinweise

- Der Browser muss WebGL unterstützen.
- Für den Multiplayer werden eine Internetverbindung und eine funktionierende WebRTC-Verbindung benötigt.
- Firewalls oder Netzwerkeinstellungen können Peer-to-Peer-Verbindungen verhindern.
- Der Multiplayer wird über eine Host-ID organisiert. Der Host verwaltet den gemeinsamen Spielzustand.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).

---

**Entwickelt von [Benninator111](https://github.com/Benninator11).**
