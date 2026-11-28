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

**AI Playground** ist eine browserbasierte 3D-Spielwelt. Ein autonomer KI-Roboter erkundet eine Insel, entdeckt Objekte und interagiert mit seiner Umgebung. Du kannst die Welt beobachten, die Kamera frei bewegen, Gegenstände platzieren und gemeinsam mit anderen Spielern spielen.

Die 3D-Darstellung basiert auf [Three.js](https://threejs.org/). Der Multiplayer nutzt [PeerJS](https://peerjs.com/) und WebRTC.

## Funktionen

### 3D-Spielwelt
- Große Insel mit Bäumen, Felsen, Ruinen, Teich und Holzbrücke
- Erweiterte Außenregion mit Frostbucht, Windklippen, Schiffswrack und Dünenfeld
- Animiertes Wasser mit reduzierter Geometrie und begrenzter Update-Frequenz, Wolken, Beleuchtung und Schatten
- Instanzierte Grashalme, Bäume, Blüten und Felsen für deutlich weniger Draw Calls
- Schneller vorgefülltes KI-Wegenetz: Hindernisse werden räumlich in das Navigationsgitter eingetragen, statt bei jeder einzelnen Gitterzelle erneut vollständig durchsucht zu werden
- Adaptive Renderauflösung, die die Bildrate beobachtet und die Pixeldichte bei Bedarf automatisch anpasst

### Autonome KI
- Erkundet die Insel selbstständig
- Erkennt Objekte und bewegt sich zu interessanten Punkten
- A*-Wegfindung mit Kollisionsprüfung und geglätteten Wegen
- Ortsgedächtnis: merkt sich besuchte Bereiche und sucht bewusst nach unbekannten Zonen
- Bewertet Ziele nach Entfernung, individuellem Interesse, Wiederholungen, Gefahrenrisiko und gewähltem KI-Modus
- Plant dynamisch um: Während sie unterwegs ist, vergleicht sie neue Items mit ihrem aktuellen Ziel und wechselt nur bei einem deutlich besseren Angebot
- Reagiert schneller auf neu platzierte Items – auch wenn ein Mitspieler sie im Multiplayer platziert
- Priorisiert Medkits bei niedriger Gesundheit und Energiequellen bei niedrigem Akku; ruht nur, wenn keine passende Aufladung erreichbar ist
- Vier Verhaltensprofile: Ausgeglichen, Entdecker, Sammler und Neugierig
- Lernende Interessen: Die KI passt ihre Objekt-Bewertung an frühere Interaktionen an
- Natürliche, situationsabhängige Gedankenblasen: Die KI kommentiert Orte, Gebäude, Items, Energie und Erkundungen mit wechselnden inneren Monologen
- Energieverwaltung mit Aufladen an Kristallen, Lagerfeuern oder durch Pausen
- Lebenspunkte mit Health-Bar und langsamer Regeneration
- Drei Gefahrenzonen: Vulkanhitze, giftiger Sumpf und elektrisches Feld
- Die KI besucht selbstständig Gebäude und kann durch markierte Eingänge hinein- und wieder hinausgehen
- Drei individuelle Innenräume: Wärterzimmer im Leuchtturm, Planetarium in der Sternwarte und Ruinenarchiv mit eigenen Möbeln
- Die KI verliert je nach Gefahrenzone HP, warnt vor Gefahr und sucht automatisch einen Fluchtweg
- Rote Gefahrenkreise auf der Minikarte zeigen die Risikobereiche
- Medkits heilen; Schild-Orbs schützen zeitweise vor allen Gefahrenzonen
- Speed-Orbs geben einen zeitlich begrenzten Temposchub; XP-Sterne geben zusätzliche Erfahrung
- Alternative Ausweichrouten, wenn Wege blockiert sind
- Pause/Fortsetzen und XP-/Level-Fortschritt
- Umgeht Hindernisse und sucht bei Bedarf neue Wege
- Interagiert mit Münzen, Sprungpads, Lagerfeuern und Kisten

### Ausrüstung und Objekte
- **Jetpack:** Die KI kann schweben
- **Speed-Boots:** Erhöhen die Bewegungsgeschwindigkeit
- **Zauberhut:** Kosmetische Ausrüstung
- 30 Item-Arten: 10 Grund-Items und 20 neue Spezial-Items mit eigenen 3D-Modellen, Animationen und Effekten
- Die Insel startet automatisch mit allen Item-Arten; eingesammelte Welt-Items werden nach und nach ersetzt
- Spezialeffekte: Münzmagnet, Doppel-XP, Radar, Glücksbonus, Sprung-Booster, Teleport, Zeitkristall und mehrere Heil-/Energie-Funde
- Wechselnde Expedition-Aufgaben mit XP- und Münzbelohnungen
- Platzierbare Sprungpads, Lagerfeuer, Holzkisten, Goldmünzen, Signal-Beacons, Energie-Kristalle, Medkits, XP-Sterne, Speed-Orbs und Schild-Orbs
- Signal-Beacons geben der KI Erfahrungspunkte und werden als langfristige Ziele gespeichert
- KI zurücksetzen, Welt-Items neu verteilen und platzierte Objekte entfernen

### Kamera und Multiplayer
- Freie Kamera und KI-Verfolgungsmodus
- Minikarte mit KI-Position, Zielen, Landmarken und aktuellem Weg
- Dynamischer Tag-/Nachtzyklus
- Leuchtturm, Kristallgarten, Vulkanplateau, Sternwarte, giftiger Sumpf und Elektrofeld als Orientierungspunkte
- Inselradius auf 150 Einheiten erweitert
- Vier neue Randregionen: Frostbucht, Windklippen, Schiffswrack und Dünenfeld
- Tastatur- und Maussteuerung am Desktop
- Touch-Steuerung für Smartphones und Tablets mit virtuellem Bewegungsstick, separater Kamera-Steuerung und Höhen-Tasten
- Touch-optimierte Menüs mit ausklappbaren Raum- und Spieleinstellungen sowie größeren Bedienelementen
- Räume mit kurzen, leicht teilbaren 6-stelligen alphanumerischen Codes im Format `ABC-123` erstellen und beitreten
- Raumcodes werden automatisch auf Kollisionen geprüft; ältere PeerJS-IDs bleiben weiterhin als Beitrittsziel nutzbar
- Spieler-Drohnen und Synchronisierung der gemeinsamen Spielwelt
- Raum-Chat mit Systemmeldungen
- Ping-/Verbindungsanzeige und Spielerzahl
- Verbindungs-Handshake, Heartbeats und bis zu drei automatische Wiederverbindungsversuche
- Bis zu 7 beitretende Clients pro Host

## Projektstruktur

```text
Ai-Playgund/
├── index.html
├── css/
│   └── style.css
└── js/
    ├── bootstrap.js
    ├── 01-world.js
    ├── 02-entities.js
    ├── 03-ai.js
    ├── 04-multiplayer.js
    ├── 05-controls.js
    └── 06-app.js
```

| Datei | Aufgabe |
| --- | --- |
| `index.html` | HTML-Grundstruktur und Einbindung der Ressourcen |
| `css/style.css` | Oberfläche, Panels, Buttons und responsive Layouts |
| `js/bootstrap.js` | Prüft Three.js/WebGL und startet den Datei-Loader |
| `js/01-world.js` | Renderer, Szene, Licht, Geometrie und Insel |
| `js/02-entities.js` | KI-Zustand, Objekte, Partikel und Roboter |
| `js/03-ai.js` | Kollisionen, A*-Navigation und autonome KI-Logik |
| `js/04-multiplayer.js` | Spielerdrohnen, HUD-Hilfen und PeerJS |
| `js/05-controls.js` | Aktionen, Kamera, Tastatur und Maus |
| `js/06-app.js` | Overlays, dynamische Beleuchtung, Minikarte und Render-Schleife |

Die JavaScript-Dateien werden in definierter Reihenfolge ausgeführt. Der Loader startet ihre Downloads parallel, damit die gemeinsame Laufzeitumgebung erhalten bleibt und die Dateien nicht unnötig nacheinander geladen werden müssen.

## Starten

Es ist kein npm-Build und keine Paketinstallation nötig.

1. Repository herunterladen oder klonen.
2. `index.html` in einem aktuellen Browser öffnen.

Für lokale Tests empfiehlt sich ein kleiner Webserver:

```bash
python3 -m http.server 8000
```

Anschließend im Browser öffnen: `http://localhost:8000`

## Steuerung

| Aktion | Steuerung |
| --- | --- |
| Kamera bewegen / fliegen | W, A, S, D oder Pfeiltasten |
| Nach oben fliegen | Leertaste |
| Nach unten fliegen | Shift |
| Umschauen | Rechte Maustaste halten und Maus bewegen |
| Ausgewähltes Objekt platzieren | Linksklick auf die Insel |
| HUD ein-/ausblenden | H |

## Technologien

- HTML5 und CSS
- JavaScript
- Three.js r128
- PeerJS 1.5.4 / WebRTC

Three.js und PeerJS werden über externe CDNs geladen. Zum Starten ist deshalb eine Internetverbindung erforderlich.

## Hinweise

- Der Browser muss WebGL unterstützen.
- Für Multiplayer werden eine Internetverbindung und eine funktionierende WebRTC-Verbindung benötigt.
- Firewalls oder Netzwerkeinstellungen können Peer-to-Peer-Verbindungen verhindern.
- Die aufgeteilten Dateien verbessern Struktur und Wiederverwendbarkeit des Browser-Caches. Das Aufteilen allein garantiert keine kürzere Erstladezeit; dafür sind auch Dateigröße, Netzwerk und CDN-Ladezeiten entscheidend.

## Lizenz

Dieses Projekt steht unter der [MIT-Lizenz](LICENSE).

---

**Entwickelt von [Benninator111](https://github.com/Benninator11).**


## Dynamische Insel-Events

Auf der Insel starten automatisch zeitlich begrenzte Ereignisse. Dazu gehören Kristallregen, Schatzjagd, Energiewelle, Sternenpfad und Signaljagd. Jedes Event zeigt Ziel, Fortschritt, Restzeit und Belohnung im Spiele-Menü. Wer das Ziel rechtzeitig erreicht, erhält zusätzliche XP und Münzen. Während eines Events können passende Bonus-Items auf der Insel erscheinen.

Im Multiplayer verwaltet der Host die Events; Status, Fortschritt und Belohnungen werden mit den Clients synchronisiert.


## Mehrere KI-Bewohner und Langzeit-Spiel

Neben dem zentralen KI-Player leben drei weitere autonome Bewohner auf der Insel: Nova, Pixel und Kira. Sie haben unterschiedliche Interessen, suchen eigenständig Items und Orientierungspunkte und besitzen eigene Bewegungsziele. Wenn sie einander oder den zentralen KI-Player sehen, können sie sich treffen, Gespräche führen und Freundschaften aufbauen. Zwei Bewohner können nach einem Gespräch gemeinsam zu einem Ziel aufbrechen. Gespräche und Bewohnerpositionen werden im Multiplayer vom Host synchronisiert.

Die Insel-Chronik speichert die Spielzeit, KI-Gespräche, abgeschlossene Events, erkundete Gebiete und seltene Funde lokal im Browser. Langzeit-Ränge werden nach einer, drei, sechs und zwölf Stunden freigeschaltet. Event-Reihenfolgen wechseln zufällig; ein Freundschafts-Event fordert die KI-Bewohner zusätzlich zum Austausch auf.
