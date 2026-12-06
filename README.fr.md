[English](README.md) | [Português](README.pt-BR.md) | [Deutsch](README.de.md) | **Français**

# FNS Repasses — Alagoas

Application locale permettant d'explorer les transferts fédéraux du Fonds National de Santé brésilien (**FNS**) vers les **102 communes de l'État d'Alagoas** ainsi que le **Fonds de Santé de l'État (`AL`)**.

J'ai développé cet outil parce que consulter l'historique des financements du SUS directement sur le portail officiel reste lent et limité à des recherches paginées. Ici, une fois synchronisées, les données sont stockées localement dans SQLite : plus de 20 ans d'historique (2004–2026, environ 452 000 écritures) répondent en quelques millisecondes et fonctionnent entièrement hors ligne.

![Vue d'ensemble et carte officielle IBGE d'Alagoas](docs/screenshots/visao-geral-desktop.png)

## Fonctionnalités

- **Vue d'ensemble et carte des 102 communes :** Carte choroplèthe basée sur le maillage officiel de l'IBGE pour Alagoas (embarquée hors ligne). Cliquer sur une commune ouvre directement son tableau de bord. Le Fonds de l'État (`AL`) reste toujours séparé de Maceió (`2704302`).
- **Tableau de bord communal :** Analyse dédiée à une seule commune parmi les 102 (sans mélanger les fonds de l'État), avec évolution mensuelle empilée (Fonds à Fonds + Autres paiements), moyenne mensuelle, composantes SUS, variation d'un mois à l'autre et top 5 des actions/programmes.
- **Explorateur de paiements et filtres :** Recherche libre et tri sur toute la base avec filtres par période, territoire, modalité, bloc de financement, composante SUS, action (code ou nom), CPF/CNPJ/UG, bénéficiaire, sphère administrative, dossier, proposition, arrêté, ordre bancaire (OB) et date d'OB. Inclut la fiche complète du paiement et l'export CSV (UTF-8 avec BOM).
- **Comparaison côte à côte (A × B) :** Compare deux périodes ou deux territoires avec écart absolu, variation en pourcentage et graphiques divergents.
- **Couverture, synchronisation et rapports PDF :** Distingue mois couverts, mois vérifiés sans paiement et mois manquants, synchronise de nouvelles périodes depuis l'API officielle du FNS à la demande et télécharge **6 rapports PDF A4** en un clic (Synthèse, Détaillé multipage, Comparatif A×B, Rapport communal, Justificatif d'OB et Dossier complet).
- **Front-end sans étape de build :** HTML, CSS et JavaScript (ES Modules) purs, avec menus déroulants avec recherche intégrée, sélecteur de période `4×3`, barres de défilement personnalisées et interface mobile responsive.

## Captures d'écran

| Tableau de bord communal | Comparaison côte à côte |
| --- | --- |
| ![Tableau de bord communal](docs/screenshots/dashboard-municipio.png) | ![Comparaison côte à côte](docs/screenshots/comparativo-lado-a-lado.png) |

| Sélecteur de période | Aperçu de rapport PDF A4 |
| --- | --- |
| ![Sélecteur de période](docs/screenshots/controles-neopop.png) | ![Rapport PDF A4](docs/screenshots/relatorio-pdf-a4.png) |

<details>
<summary>Version mobile (390px)</summary>
<br />
<img src="docs/screenshots/mobile-responsivo.png" alt="Version mobile" width="300" />
</details>

## Lancer le projet en local

### Prérequis
- **Java 17+**
- **Python 3** (bibliothèque standard uniquement, aucun paquet `pip` requis)
- Optionnel : Chromium, Chrome, Brave ou Edge installé en local pour le téléchargement direct en `.pdf` en 1 clic (sinon, le navigateur prend le relais via l'impression PDF).

### Démarrage rapide (macOS / Linux)

```bash
git clone https://github.com/briito-yuri/FNSSystem.git
cd FNSSystem
./iniciar-sistema.command
```

Sur macOS, un double-clic sur `iniciar-sistema.command` dans le Finder suffit. Le script compile le JAR au premier lancement si nécessaire, démarre l'API Java sur `127.0.0.1:8765`, lance le proxy front-end sur `127.0.0.1:5173` et ouvre automatiquement le navigateur.

### Démarrage manuel (Windows / Linux / macOS)

```bash
# Terminal 1 — compiler et démarrer le back-end Java
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — démarrer le front-end + proxy /api
python3 frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765
```

Ouvrez ensuite `http://127.0.0.1:5173/`.

### Premier chargement des données

La base SQLite locale n'est pas versionnée dans Git afin de garder le dépôt léger. Au premier lancement, utilisez l'onglet **05 · Fontes & PDF** pour importer la période souhaitée, ou lancez la commande suivante :

```bash
cd "Projeto FNS Repasses"
java -jar target/fns-repasses.jar atualizar --de 2025-01 --ate 2025-12
```

## Structure du dépôt

```text
FNSSystem/
├── iniciar-sistema.command   # Lance le back-end et le front-end ensemble
├── iniciar-backend.command   # Lance uniquement l'API Java
├── frontend/                 # HTML, CSS, ES Modules, carte IBGE et dev-server.py
├── Projeto FNS Repasses/     # Collecteur Java 17 + SQLite, API locale et 27 tests
└── docs/screenshots/         # Captures d'écran utilisées dans la documentation
```

## Notes techniques

- Tous les montants sont stockés et additionnés en centimes entiers (`long`), puis convertis en BRL uniquement à l'affichage.
- Le Fonds de Santé de l'État (`AL`) n'est jamais mélangé à Maceió (`2704302`) dans les requêtes, classements, cartes ou PDF.
- Les paiements publiés sans bloc par le FNS sont conservés sous le libellé `Sem bloco informado pelo FNS`.
- Suite de tests d'intégration du back-end : `./mvnw -B -ntp clean verify` (27 tests). Plus de détails sur la CLI et l'API dans [Projeto FNS Repasses/README.md](Projeto%20FNS%20Repasses/README.md).

## Auteur

**Yuri Henrique** — [Portfolio](https://briito-yuri.github.io/brito-yuri/) · [GitHub](https://github.com/briito-yuri) · [LinkedIn](https://www.linkedin.com/in/yuri-h-santos/)
