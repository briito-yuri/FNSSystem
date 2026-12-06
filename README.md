**English** | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | [Français](README.fr.md)

# FNS Repasses — Alagoas

A local web app to explore federal public health transfers from Brazil's National Health Fund (**FNS**) to all **102 municipalities of Alagoas** and the **State Health Fund (`AL`)**.

I built this because checking historical SUS funding directly on the official portal is slow and limited to small paginated queries. Everything here runs locally on SQLite after syncing — queries over more than 20 years of records (2004–2026, ~452k entries) respond in milliseconds and work completely offline.

![Overview and Alagoas IBGE Map](docs/screenshots/visao-geral-desktop.png)

## What it includes

- **Overview & 102-municipality map:** Choropleth map built from the official IBGE geometry for Alagoas (embedded offline). Clicking any municipality jumps straight to its breakdown. The State Health Fund (`AL`) is always kept separate from Maceió (`2704302`).
- **Municipality view:** Dedicated dashboard for a single municipality (1 of 102, never mixed with state-level funds), with stacked monthly transfers (Fund-to-Fund vs. Other Payments), monthly average line, SUS components, month-over-month variation, and top 5 programs/actions.
- **Transfers explorer & filters:** Search and sort across all records with filters for period, territory, modality, funding block, SUS component, action (code or name), CPF/CNPJ/UG, beneficiary, sphere, process, proposal, ordinance, bank order (OB), and OB date range. Includes full OB details and UTF-8 BOM CSV export.
- **Side-by-side comparison:** Compare two date ranges or two territories with absolute differences, percentage variation, and diverging charts.
- **Coverage, live sync & PDF reports:** Tracks coverage per month and modality (covered with entries, checked with zero entries, or missing), syncs new periods from the official FNS API on demand, and downloads **6 A4 PDF reports** in one click (Summary, Detailed multi-page, Comparison A×B, Municipality report, Bank Order receipt, and Full Dossier).
- **Zero-build front-end:** Plain HTML, CSS, and ES Modules with custom dropdowns, a custom 4×3 month-range picker, custom scrollbars, and a responsive mobile layout.

## Screenshots

| Municipality dashboard | Side-by-side comparison |
| --- | --- |
| ![Municipality dashboard](docs/screenshots/dashboard-municipio.png) | ![Side-by-side comparison](docs/screenshots/comparativo-lado-a-lado.png) |

| Custom period picker | A4 PDF report preview |
| --- | --- |
| ![Custom period picker](docs/screenshots/controles-neopop.png) | ![A4 PDF report](docs/screenshots/relatorio-pdf-a4.png) |

<details>
<summary>Mobile layout (390px)</summary>
<br />
<img src="docs/screenshots/mobile-responsivo.png" alt="Mobile layout" width="300" />
</details>

## Running locally

### Requirements
- **Java 17+**
- **Python 3** (standard library only, no `pip` packages needed)
- Optional: Chromium, Chrome, Brave, or Edge installed locally for 1-click direct `.pdf` file downloads (otherwise it falls back to the browser's print-to-PDF).

### Quick start (macOS / Linux)

```bash
git clone https://github.com/briito-yuri/FNSSystem.git
cd FNSSystem
./iniciar-sistema.command
```

On macOS you can also double-click `iniciar-sistema.command` in Finder. It builds the JAR on the first run if needed, starts the Java API on `127.0.0.1:8765`, starts the front-end proxy on `127.0.0.1:5173`, and opens the browser.

### Manual start (Windows / Linux / macOS)

```bash
# Terminal 1 — build & start the Java back-end
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — start the front-end server + /api proxy
python3 frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765
```

Then open `http://127.0.0.1:5173/`.

### Loading data for the first time

The local SQLite database is kept out of Git to keep the repo small. Once the app is running, go to tab **05 · Fontes & PDF** and trigger a sync for whatever period you want, or run it from the terminal:

```bash
cd "Projeto FNS Repasses"
java -jar target/fns-repasses.jar atualizar --de 2025-01 --ate 2025-12
```

## Repository structure

```text
FNSSystem/
├── iniciar-sistema.command   # Starts back-end + front-end together
├── iniciar-backend.command   # Starts only the Java API
├── frontend/                 # HTML, CSS, ES Modules, IBGE map data, dev-server.py
├── Projeto FNS Repasses/     # Java 17 + SQLite collector, local HTTP API, 27 tests
└── docs/screenshots/         # App screenshots used in this README
```

## Implementation notes

- All monetary values are stored and summed as integer cents (`long`) and only formatted to BRL on display.
- The State Health Fund (`AL`) is isolated from Maceió (`2704302`) across queries, rankings, maps, and PDFs.
- Entries published by FNS without a funding block are preserved as `Sem bloco informado pelo FNS`.
- Back-end integration suite: `./mvnw -B -ntp clean verify` (27 tests). See [Projeto FNS Repasses/README.md](Projeto%20FNS%20Repasses/README.md) for CLI and API details.

## Author

**Yuri Henrique** — [Portfolio](https://briito-yuri.github.io/brito-yuri/) · [GitHub](https://github.com/briito-yuri) · [LinkedIn](https://www.linkedin.com/in/yuri-h-santos/)
