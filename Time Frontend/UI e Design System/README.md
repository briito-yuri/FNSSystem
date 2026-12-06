# UI e Design System

Subagente responsável: `ui-design-system`

## Missão

Traduzir o sistema visual aprovado pelo [Team de Design](../../Team%20de%20Design/README.md) (`V7.1.6 · Alagoas × Portfólio` + `V7.1.3 · Animações` + `Relatórios de PDFs · V3` — 5 modelos A4) em tokens CSS, componentes Neo-Pop reutilizáveis, assets otimizados e geometria do mapa coroplético de Alagoas.

## Escopo de Atuação

- **Design Tokens e Base CSS (`frontend/css/`):** paleta Alagoas × Portfólio, contornos nítidos Neo-Pop, sombras deslocadas, tipografia com algarismos tabulares (`tabular-nums`), contraste WCAG AA/AAA e responsividade Desktop (`1440px`) + Mobile (`390px`).
- **Animações (`V7.1.3`):** brilho especular na Logo `YH`, ondulação da Bandeira de Alagoas, micro-interações de hover/press (incluindo elevação `-3px` nos botões `Portfólio ↗`, `GitHub ↗`, `LinkedIn ↗`) e respeito total a `prefers-reduced-motion`.
- **Assets Oficiais (`frontend/assets/`):** Logo oficial `YH` de Yuri Henrique e ícones/ilustrações vetoriais limpas.
- **Geometria de Alagoas (`frontend/js/alagoas-map-data.js`):** dados vetoriais para renderização do mapa coroplético dos municípios de Alagoas e card destacado do Fundo Estadual (`AL`).
- **Folha de Impressão (`@media print`):** estilos A4 (`794×1123`) para os 5 modelos oficiais de `Relatórios de PDFs · V3` (`Resumido`, `Detalhado`, `Comparativo A × B`, `Relatório do Município` e `Ficha do Pagamento / OB`).

## Referências do Estúdio de Design

- [design-tokens.md](../../Team%20de%20Design/Direcao%20de%20Arte/design-tokens.md)
- [tokens.css](../../Team%20de%20Design/Direcao%20de%20Arte/tokens.css)
- [tokens.json](../../Team%20de%20Design/Direcao%20de%20Arte/tokens.json)
- [Assets da Logo YH](../../Team%20de%20Design/Figcraft/assets/logo/)
