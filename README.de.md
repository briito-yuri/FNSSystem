[English](README.md) | [Português](README.pt-BR.md) | **Deutsch** | [Français](README.fr.md)

# FNS Repasses — Alagoas

Eine lokale Webanwendung zur Auswertung von Bundeszuweisungen des brasilianischen Nationalen Gesundheitsfonds (**FNS**) an alle **102 Gemeinden von Alagoas** sowie den **Landesgesundheitsfonds (`AL`)**.

Der Hintergrund ist simpel: Historische SUS-Zahlungen direkt über das offizielle Portal zu prüfen, ist träge und auf kurze Seitenabfragen beschränkt. Hier werden die Daten nach dem Abruf lokal in SQLite gespeichert — danach lassen sich über 20 Jahre Datenbestand (2004–2026, rund 452.000 Buchungen) in Millisekunden und komplett offline auswerten.

![Übersicht und offizielle IBGE-Karte von Alagoas](docs/screenshots/visao-geral-desktop.png)

## Funktionsumfang

- **Übersicht & Gemeinde-Karte (102 Gemeinden):** Choroplethenkarte auf Basis der offiziellen IBGE-Geometrie für Alagoas (offline eingebettet). Ein Klick auf eine Gemeinde öffnet direkt deren Detailansicht. Der Landesfonds (`AL`) bleibt strikt von Maceió (`2704302`) getrennt.
- **Gemeinde-Dashboard:** Einzelansicht für genau eine der 102 Gemeinden (ohne Landesmittel) mit gestapeltem Monatsverlauf (Fonds-zu-Fonds + sonstige Zahlungen), Monatsdurchschnitt, SUS-Komponenten, Monatsveränderungen und den Top-5-Programmen.
- **Buchungssuche & Detailfilter:** Volltextsuche und Sortierung über alle Einträge mit Filtern für Zeitraum, Gebiet, Zahlungsart, Finanzierungsblock, SUS-Komponente, Maßnahme (Code/Name), CPF/CNPJ/UG, Empfänger, Verwaltungsebene, Vorgangsnummer, Antrag, Verordnung, Bankanweisung (OB) und OB-Datum. Inklusive vollständiger Detailansicht und CSV-Export (UTF-8 mit BOM).
- **Direktvergleich (A × B):** Vergleicht zwei Zeiträume oder zwei Gebiete mit absoluten Differenzen, prozentualen Abweichungen und divergierenden Balkendiagrammen.
- **Abdeckung, Synchronisation & PDF-Berichte:** Unterscheidet pro Monat zwischen geladenen Daten, geprüften Monaten ohne Zahlungen und fehlenden Monaten, lädt neue Zeiträume bei Bedarf direkt vom FNS nach und erzeugt **6 A4-PDF-Berichte** per Klick (Kurzbericht, detaillierter Mehrseitenbericht, Vergleich A×B, Gemeindebericht, Zahlungsbeleg/OB und Gesamtdossier).
- **Front-End ohne Build-Prozess:** Reines HTML, CSS und JavaScript (ES Modules) mit eigenen Such-Dropdowns, einem 4×3-Monatswähler, angepassten Scrollbars und mobiler Ansicht.

## Screenshots

| Gemeinde-Dashboard | Direktvergleich (A × B) |
| --- | --- |
| ![Gemeinde-Dashboard](docs/screenshots/dashboard-municipio.png) | ![Direktvergleich](docs/screenshots/comparativo-lado-a-lado.png) |

| Zeitraum-Auswahl | A4-PDF-Vorschau |
| --- | --- |
| ![Zeitraum-Auswahl](docs/screenshots/controles-neopop.png) | ![A4-PDF-Bericht](docs/screenshots/relatorio-pdf-a4.png) |

<details>
<summary>Mobile Ansicht (390px)</summary>
<br />
<img src="docs/screenshots/mobile-responsivo.png" alt="Mobile Ansicht" width="300" />
</details>

## Lokal starten

### Voraussetzungen
- **Java 17+**
- **Python 3** (nur Standardbibliothek, keine `pip`-Abhängigkeiten)
- Optional: lokal installiertes Chromium, Chrome, Brave oder Edge für den direkten 1-Klick-PDF-Download (andernfalls greift der Browser-PDF-Druck).

### Schnellstart (macOS / Linux)

```bash
git clone https://github.com/briito-yuri/FNSSystem.git
cd FNSSystem
./iniciar-sistema.command
```

Unter macOS reicht auch ein Doppelklick auf `iniciar-sistema.command` im Finder. Beim ersten Start wird bei Bedarf das JAR gebaut, die Java-API auf `127.0.0.1:8765` sowie der Front-End-Proxy auf `127.0.0.1:5173` gestartet und der Browser geöffnet.

### Manueller Start (Windows / Linux / macOS)

```bash
# Terminal 1 — Java-Back-End bauen und starten
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — Front-End-Server + /api-Proxy starten
python3 frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765
```

Anschließend `http://127.0.0.1:5173/` im Browser öffnen.

### Erstbefüllung der Datenbank

Die lokale SQLite-Datei liegt bewusst außerhalb von Git, damit das Repository schlank bleibt. Nach dem Start kannst du im Tab **05 · Fontes & PDF** einen beliebigen Zeitraum abrufen oder ihn direkt per CLI laden:

```bash
cd "Projeto FNS Repasses"
java -jar target/fns-repasses.jar atualizar --de 2025-01 --ate 2025-12
```

## Projektstruktur

```text
FNSSystem/
├── iniciar-sistema.command   # Startet Back-End und Front-End zusammen
├── iniciar-backend.command   # Startet nur die Java-API
├── frontend/                 # HTML, CSS, ES Modules, IBGE-Karte, dev-server.py
├── Projeto FNS Repasses/     # Java 17 + SQLite-Collector, lokale API, 27 Tests
└── docs/screenshots/         # Screenshots für die Dokumentation
```

## Technische Hinweise

- Alle Beträge werden als ganze Cent-Werte (`long`) gespeichert und summiert — erst bei der Anzeige erfolgt die Umrechnung in BRL.
- Der Landesgesundheitsfonds (`AL`) wird in Abfragen, Rankings, Karten und PDFs strikt getrennt von Maceió (`2704302`) geführt.
- Zahlungen ohne Blockangabe im FNS bleiben explizit als `Sem bloco informado pelo FNS` erhalten.
- Back-End-Integrationstests: `./mvnw -B -ntp clean verify` (27 Tests). Weitere CLI- und API-Details stehen in [Projeto FNS Repasses/README.md](Projeto%20FNS%20Repasses/README.md).

## Autor

**Yuri Henrique** — [Portfolio](https://briito-yuri.github.io/brito-yuri/) · [GitHub](https://github.com/briito-yuri) · [LinkedIn](https://www.linkedin.com/in/yuri-h-santos/)
