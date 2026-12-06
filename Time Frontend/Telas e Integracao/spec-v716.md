# Especificação Visual e de Integração — FNS Repasses Alagoas (FigCraft `V7.1.6` + `V7.1.3` + `PDFs V3`)

> Documento-fonte de verdade para a construção das telas em HTML5 + CSS3 + JavaScript ES Modules puro (`frontend/`), extraído diretamente das folhas oficiais do `/Users/brito/Desktop/FNSSystem /Team de Design/Figcraft/FNS Repasses.figcraft` e das prévias oficiais:
> - `V7.1.6 · Alagoas × Portfólio` (`V7.1.6-Alagoas-Portfolio.png` — 7 telas Desktop)
> - `V7.1.6 · Mobile (Alagoas × Portfólio)` (`V7.1.6-Mobile-Alagoas-Portfolio.png` — 8 telas Mobile)
> - `V7.1.3 · Animações` (`V7.1.3-Animacoes.png` — 3 pranchas de animação & física tátil)
> - `Relatórios de PDFs · V3` (`Relatorios-de-PDFs-V3.png` — 5 modelos A4 `794×1123`)

---

## 1. Regras Invioláveis de Produto e Linguagem Final

1. **Linguagem 100% voltada ao usuário final (sem jargão técnico interno):**
   - Sempre exibir datas e modalidades por extenso: `"Julho de 2025 · Fundo a Fundo"` (nunca `"2025-07 FAF"`).
   - Sempre exibir status local amigável: `"Base local · Funciona sem internet"` (Desktop) / `"● Sem internet"` (Mobile) — nunca `"SQLite :8765 offline"`.
   - **Proibido exibir caixas internas:** não renderizar blocos técnicos de Procedência/Isolamento, CGU interna ou Regras de Segurança de Relatório na interface principal.
   - **Aviso de lacunas condicional:** só exibir aviso de meses faltantes quando `GET /api/cobertura/recorte` retornar `faltantes.length > 0`.
2. **Integridade de domínio FNS:**
   - **Fundo Estadual (`AL`) ≠ Maceió (`2704302`):** jamais somar o Fundo Estadual dentro de Maceió. No mapa, `AL` aparece no card lateral `"Fora do Mapa Municipal"`. Na aba `02 Município`, o seletor aceita **apenas 1 dos 102 municípios** (Estado `AL` não entra).
   - **Sem bloco informado:** preservar literalmente `"Sem bloco informado pelo FNS"` (código `0` / vazio) sem omitir nem reclassificar.
   - **Campos vazios:** renderizar sempre `"—"`.
   - **Valores monetários:** sempre recebidos em centavos inteiros (`long`) da API; nunca somar floats no front-end — dividir por `100` somente na formatação (`pt-BR`, `BRL`).
   - **Três estados reais de cobertura:** `✓ Coberto (com pag.)`, `0 Consultado · 0 pag. (sem lacuna)` e `✕ Ausente (fora da base e dos totais)`.

---

## 2. Identidade Visual, Paleta Exata (`V7.1.6`) e Tipografia

### 2.1 Paleta Oficial Extraída do FigCraft `V7.1.6`

| Papel Visual | Hex | Onde é usado |
| --- | --- | --- |
| **Canvas Principal (Creme Quente)** | `#FFF9E7` | Fundo das 5 páginas Desktop/Mobile, card de filtros em PDFs |
| **Fundo Header / Footer / Binder** | `#EEE7D6` | Faixa superior (100px Desktop / 64px Mobile), rodapé autoral, backdrop de modais |
| **Superfície de Card** | `#FFFFFF` | Cards, tabelas, inputs, abas inativas, botão `LinkedIn ↗` |
| **Superfície Suave / Zebra** | `#F6F0DF` | Linhas alternadas, cards de fonte, fundo interno de seções (`#F7F2E4` palco do mapa) |
| **Linha de Grade / Divisória** | `#E2D9C2` / `#DDD5C0` / `#E6DFCB` | Grade cartográfica do mapa, bordas internas suaves |
| **Tinta Principal / Borda / Sombra** | `#22281E` | Títulos, texto forte, contornos `2px` Neo-Pop, sombras rígidas deslocadas (`4px 4px 0`) |
| **Texto Secundário** | `#525A4C` | Subtítulos, metadados, labels de eixos, abas inativas |
| **Rótulo Geográfico** | `#64748B` | Rótulos do mapa (`SERTÃO`, `AGRESTE`, `LITORAL · ATLÂNTICO`, `RIO SÃO FRANCISCO`) |
| **Azul Marinho Hero (Navy)** | `#142B5B` (`#0D1D3F` escuro) | KPI Hero, cabeçalhos de tabela e modais, faixa >20mi no mapa, badge aba ativa, botão `GitHub ↗`, barra de pico |
| **Azul Cobalto Alagoas** | `#1D70B8` | Links, percentuais, títulos de seção, faixa 6–20mi no mapa, barra Fundo a Fundo, foco teclado (`3px solid #1D70B8`) |
| **Azul Claro / Linha Selecionada** | `#DCEAF7` / `#EEF5FC` | Linha selecionada em Lançamentos, faixa <2mi no mapa, badge número de aba inativa, fundo bancário no PDF 05 |
| **Azul Médio-Claro** | `#94C1E8` / `#9AC2E6` | Faixa 2–6mi no mapa, barras secundárias da Evolução Mensal |
| **Dourado Sol Alagoas** | `#DEB03C` (`#E5BE57` brilho) | Aba fichário ativa + régua horizontal `6px`, botão CTA (`Atualizar FNS`, `Portfólio ↗`, `Aplicar filtros`), polígono de Maceió e hover no mapa, barra do mês ativo `Jul ★`, card valor líquido no detalhe |
| **Creme Dourado Suave** | `#F9EFC7` | Card Fundo Estadual `AL`, card KPI Posição em Alagoas, linhas `Outros Pagamentos / Sem bloco`, hover de aba |
| **Âmbar Escuro (Texto em Dourado)** | `#734D0B` | Textos e badges sobre fundo dourado/creme (`0,79% do bruto`, subtítulo Estado AL, aviso `Sem bloco`) |
| **Vermelho Carmim Alagoas** | `#C82333` | Pill `ALAGOAS`, barras negativas no Divergente, badge Filtros Avançados, faixa vermelha da bandeira, célula `Ausente` |
| **Carmim Escuro (Texto Negativo)** | `#9B1C26` | Valores negativos (`-R$ 30.219.099,75`, `-39,82%`, `▼ -3,65%`) |
| **Rosa Claro (Superfície Negativa)** | `#FCE4E4` / `#FDF2F2` | Card Delta negativo (`B − A`), pills de queda, header Outros Pagamentos no Card do Mês |
| **Verde Esmeralda** | `#3B8744` | Barras positivas no Divergente, células `✓ Coberto` na matriz, badge positivo, folhas do brasão |
| **Verde Escuro (Texto Positivo)** | `#1E5625` | Texto do status `"Base local · Funciona sem internet"`, variações positivas (`▲ +19,90%`) |
| **Verde Claro (Superfície Positiva)** | `#E1F2E3` / `#F1F9F2` | Pill `Status Base Local`, badge `▲ Maior alta`, área de cobertura 100% |

### 2.2 Tipografia

- **Display / Títulos / Botões / KPI Hero:** `Montserrat` (weights `700`, `800`, `900`)
- **Corpo / Labels / Descrições:** `Inter` (weights `400`, `500`, `600`, `700`)
- **Números Tabulares / Códigos / OB / IBGE / Datas:** `Liberation Mono` / `JetBrains Mono` / `ui-monospace` (`font-variant-numeric: tabular-nums`)

---

## 3. Estrutura Compartilhada: Cabeçalho, Abas Fichário, Bottom Nav e Rodapé

### 3.1 Cabeçalho Desktop (`1440×100`, fundo `#EEE7D6`)

- **Linha superior (`y: 8..50`):**
  1. **Logo Oficial YH (`42×42`):** sinete octogonal (`frontend/assets/logo/logo-yh-escura.svg` / `logo-yh-escura-512.png`) com efeito **Shimmer Sweep (`A01`)**.
  2. **Título da Marca:** `"FNS Repasses"` (`Montserrat 18px`, `#22281E`).
  3. **Bandeira de Alagoas (`30×22`, borda `2px #22281E`, sombra `2px 2px 0`):** renderizada em **Canvas 2D HiDPI 60fps ondulando ao vento (`A02`)** com fallback estático `ALAGOAS_FLAG_SVG` em `prefers-reduced-motion: reduce`.
  4. **Pill UF:** `"ALAGOAS"` (`#C82333`, texto `#FFFFFF`, `radius 8px`, sombra `2px 2px 0`).
  5. **Pill de Status:** `"Base local · Funciona sem internet"` (`#E1F2E3`, ponto verde `#3B8744`, texto `#1E5625`, pill `radius 15px`) — alimentada por `GET /api/saude`.
  6. **Resumo da Base:** `"552 meses · 452.922 repasses"` (`Inter 11.5px`, `#525A4C`) — alimentado por `GET /api/fontes`.
  7. **Pill de Recorte Ativo (à direita):** resumo amigável contextual à aba ativa (ex.: `"Julho de 2025 · Fundo a Fundo"`, `"Maceió (2704302) · Ano 2025"`, `"Jan/2025 a Jul/2025 · Todas"`, `"Atualizando Portal FNS · 75%"`), clicável para ajustar rapidamente o recorte/período.
  8. **CTA Primário (`#DEB03C`):** `"↻ Atualizar FNS"` — abre/aciona sincronização na aba `05` (`POST /api/atualizacoes`) ou mostra progresso ao vivo quando `estado === 'EM_ANDAMENTO'`.

- **Faixa de Abas Fichário (`y: 55..107`):**
  - 5 abas unificadas com estilo pasta/fichário conectadas à **régua dourada contínua de `6px` (`#DEB03C`)** delimitada por linhas de `2px #22281E`:
    1. `01` **Visão Geral**
    2. `02` **Município**
    3. `03` **Lançamentos**
    4. `04` **Comparativo**
    5. `05` **Fontes & PDF**
  - **Estado Inativa:** fundo `#FFFFFF`, badge numérico `#EEF5FC` texto `#1D70B8`, rótulo `#525A4C`.
  - **Estado Hover:** eleva `↑ 3px` com fundo `#F9EFC7` e texto `#22281E` (`120ms`).
  - **Estado Ativa:** eleva-se fundindo-se à régua dourada `#DEB03C` (ponte sem borda inferior), badge numérico `#142B5B` texto `#FFFFFF`, rótulo `#22281E`, pill `"● ATIVA"` branca com borda `#22281E`.

### 3.2 Cabeçalho & Bottom Nav Mobile (`390×844`)

- **Mobile Header (`64px`, `#EEE7D6`):** Logo YH (`32×32`) + `"FNS Repasses"` + Bandeira AL (`22×16`) + subtítulo contextual (ex.: `"Julho de 2025 · Fundo a Fundo"`) + pill `"● Sem internet"` (`#E1F2E3`).
- **Mobile Bottom Nav (`64px`, fixo na base, `#EEE7D6`, borda superior `2px #22281E`):** 5 botões exatos:
  1. `01` **Geral**
  2. `02` **Munic.**
  3. `03` **Lanç.**
  4. `04` **Comp.**
  5. `05` **Fontes**
  - Item ativo destacado em `#DEB03C` com borda `2px #22281E` e sombra rígida.

### 3.3 Rodapé Autoral Limpo (`1440×58`, `#EEE7D6`)

- **Esquerda:** Logo YH (`36×36` com shimmer) + `"Projeto desenvolvido por Yuri Henrique"` (`Montserrat 12.5px`, `#22281E`) + subtítulo `"Design & Engenharia · FNS Repasses Alagoas · Base local oficial"` (`Inter 10.5px`, `#525A4C`).
- **Direita (3 botões clicáveis sem `@`, elevação `-3px` no hover com sombra `6px` e seta `↗` deslizando):**
  1. `"Portfólio ↗"` (`#DEB03C`, texto `#22281E`)
  2. `"GitHub ↗"` (`#142B5B`, texto `#FFFFFF`)
  3. `"LinkedIn ↗"` (`#FFFFFF`, texto `#22281E`)
- No Mobile, o bloco autoral aparece de forma dedicada em `M06 Fontes` e de forma compacta no rodapé de `M04 Detalhe do Pagamento`.

---

## 4. Detalhamento Tela por Tela — Desktop (`01` a `07`)

### Tela `01` — Visão Geral & Mapa AL (`1440×1076`)

- **Seletor rápido / Pill de recorte no topo** controla período (`de`/`ate` ou mês/ano) e modalidade (`tipoConsulta`: Todas, `2` Fundo a Fundo, `3` Outros Pagamentos).
- **Aviso condicional de lacunas:** exibido no topo da área de conteúdo **somente** se `cobertura.faltantes.length > 0`.
- **Faixa de 4 KPIs (`y: 122`, altura `132px`):**
  1. **KPI Hero (`520px`, `#142B5B`, detalhe topo `#DEB03C`):**
     - Kicker `#DEB03C`: `"TOTAL LÍQUIDO · {MÊS POR EXTENSO} DE {ANO} · {MODALIDADE}"`
     - Valor `Montserrat 31px #FFFFFF`: `R$ 417.938.695,18`
     - 3 badges: `"{N} entidades · {X}% coberto"` (`#DEB03C`), variação ano-a-ano (`"▼ -3,65% vs jul/24"`), variação mês-a-mês (`"▼ -2,23% vs jun/25"`).
  2. **KPI Valor Bruto (`274px`, `#FFFFFF`):** label `"VALOR BRUTO"`, badge variação anual, valor `brutoCentavos`, rodapé `"Repasses mensais · {N} meses ausentes"`.
  3. **KPI Descontos (`274px`, `#FFFFFF`):** label `"DESCONTOS"`, badge `"{pct}% do bruto"` (`#F9EFC7` / `#734D0B`), valor `descontoCentavos`, rodapé `"Preservação líquida: {pct}%"`.
  4. **KPI Lançamentos (`276px`, `#FFFFFF`):** label `"LANÇAMENTOS"`, badge variação anual, valor `quantidade`, comparação `"vs {N} em {mês anterior/ano anterior}"`, rodapé `"102 municípios + Fundo Estadual (AL)"`.
- **Linha Principal (`y: 270`, altura `438px`):**
  1. **Card Mapa de Alagoas (`824px`):**
     - Título: `"MAPA DE ALAGOAS · {PERÍODO}"` + subtítulo `"102 municípios em 4 faixas de repasse (Maceió em Dourado) · Fundo Estadual separado ao lado"`.
     - Legenda das 4 faixas: `<2mi` (`#DCEAF7`), `2–6mi` (`#94C1E8`), `6–20mi` (`#1D70B8`), `>20mi` (`#142B5B`).
     - Canvas SVG (`viewBox="0 0 792 366"`, fundo `#F7F2E4`, grade `#E2D9C2`): bússola `N ▲`, rótulos `SERTÃO`, `AGRESTE`, `LITORAL · ATLÂNTICO`, `RIO SÃO FRANCISCO`, sombra rígida `ALAGOAS_MAP_SHADOW_PATH`, **21 polígonos reais interativos** (`frontend/js/alagoas-map-data.js`), 4 callouts dinâmicos (Maceió hero `#142B5B`, Santana do Ipanema, Arapiraca, São Miguel dos Campos).
     - **Hover no polígono (`A03`):** transição `120ms`, preenchimento `#DEB03C`, borda `2.5px`, demais suavizam para `opacity: 0.8`, tooltip flutuante `#142B5B` com nome, código IBGE, valor líquido, `% de AL` e `"Clique para filtrar →"`.
     - **Clique no polígono:** abre a aba `02 Município` já selecionada no município/polo clicado (ou filtra Lançamentos).
     - **Inset Lateral `"FORA DO MAPA MUNICIPAL"` (`258×168`, `#FFF9E7`):** badge `"ESFERA ESTADUAL · CÓD. AL"` (`#142B5B`), cartão `#DEB03C` com `"Fundo Estadual de Saúde"`, valor líquido, `"10,93% do total · 20 lançamentos"`, e nota `"≠ Não somado a Maceió (2704302)"`. Clicável para filtrar `municipio=AL` em Lançamentos.
  2. **Card Principais Destinos · Top 7 (`552px`):**
     - Título: `"PRINCIPAIS DESTINOS · TOP 7"`, subtítulo com período e modalidade, pill `"AL ≠ MACEIÓ"`.
     - Lista Top 7 (`#01` a `#07`) vinda de `GET /api/resumo/municipios`: badge de posição (`#01` em `#142B5B`), nome, subtítulo (`"2704302 · Municipal · 36 lanç."` ou `"AL · Estadual · ≠ Maceió · 20 lanç."`), valor líquido, percentual (`#1D70B8` ou `#734D0B` para `AL`) e barra proporcional. Fundo Estadual destacado em `#F9EFC7`.
     - Rodapé do card: atalho rápido `"Comparar Maceió (2704302) × Fundo Estadual (AL) · {variação}"` + botão `"Comparar →"` (navega para aba `04` pré-carregada com `2704302 × AL`).
- **Linha Inferior (`y: 724`, altura `272px`):**
  1. **Card Evolução Mensal (`888px`):**
     - Título: `"EVOLUÇÃO MENSAL {ANO} · {MODALIDADE} (R$ MILHÕES)"`, pill `"Clique no mês → abre card"`, legenda (`Mês ativo ★` `#DEB03C`, `Pico` `#142B5B`, `Outros` `#94C1E8`).
     - Gráfico de 12 barras verticais em SVG (`Jan` a `Dez`), valores no topo, eixo Y, hover com elevação e tooltip. **Clique em qualquer barra abre o Modal `06 Card do Mês` (`240ms spring`)** para aquele mês!
     - Rodapé informativo: status de cobertura do mês selecionado + resumo de valores fora do filtro de modalidade (ex.: `"Fora do filtro: Outros Pagamentos Jul/25 R$ 8,98 mi (114 lanç.)"`).
  2. **Card Blocos de Financiamento (`488px`):**
     - Título: `"BLOCOS DE FINANCIAMENTO · {PERÍODO}"`.
     - Barras horizontais por bloco vindas de `GET /api/resumo` (ex.: `Manutenção das Ações e Serviços`, `Estruturação da Rede de Serviços`).
     - Quadro dedicado em `#F9EFC7` com badge `CÓD. 0`: `"Sem bloco informado pelo FNS"` mostrando contagem/valor real (inclusive em Outros Pagamentos quando aplicável).
     - Rodapé discreto com fonte e data da última atualização (`GET /api/fontes`).

---

### Tela `02` — Dashboard do Município (`1440×1180`)

- **Barra Município Único (`1392×76`, `#FFFFFF`):**
  - Seletor `"MUNICÍPIO SELECIONADO (SOMENTE 1 DE 102)"` com busca/autocomplete contendo **exclusivamente os 102 municípios** (ex.: `Maceió · IBGE 2704302`) — Estado `AL` nunca aparece aqui.
  - Seletores `"PERÍODO INICIAL"` → `"PERÍODO FINAL"` (ex.: `Jan/2025 ▾` → `Dez/2025 ▾`).
  - Pill informativa: `"Modo Município Único · Fundo Estadual (AL) não entra aqui"`.
  - Botões: `"⇄ Comparar"` (abre aba `04` com este município no Lado A) e `"↓ PDF do Município"` (gera **PDF 04 · Relatório do Município**).
- **4 KPIs do Município (`y: 210`, altura `114px`):**
  1. **Hero (`#142B5B`):** `"TOTAL LÍQUIDO EM {MUNICÍPIO} · {PERÍODO}"`, valor líquido, badges `"Fundo a Fundo: R$ ..."` e `"Outros: R$ ..."`.
  2. **Valor Bruto · Descontos (`#FFFFFF`):** pill `"{pct}% líq."`, valor bruto, rodapé `"Descontos retidos: R$ ... ({pct}%)"`.
  3. **Repasses e Ticket Médio (`#FFFFFF`):** `"{N} lançamentos"`, `"Ticket médio: R$ ... / repasse"`, divisão `"483 Fundo a Fundo · 425 Outros Pag."`.
  4. **Posição em Alagoas (`#F9EFC7`):** pill `"{pct}% de AL"`, `"#{pos} de 102 municípios"`, `"{X}× acima/abaixo da média municipal (R$ ...)"`, `"Cobertura {ano}: ✓ {X}/{Y} meses-modalidade"`.
- **Linha Média (`y: 340`, altura `376px`):**
  1. **Evolução Mensal Empilhada + Linha de Média (`888px`):**
     - Título: `"EVOLUÇÃO MENSAL DE {MUNICÍPIO} EM {ANO} (R$ MILHÕES · EMPILHADO)"`, pill `"Clique no mês → card"`.
     - Legenda: `F. a Fundo` (`#1D70B8` / `#142B5B` pico), `Outros` (`#DEB03C`), `Média` (linha tracejada `#C82333` com pill `"Média mensal: R$ 70,3 mi"`).
     - Clicar na barra abre o Modal `06 Card do Mês` já filtrado para o município!
     - Rodapé analítico automático: pico mensal, menor mês e participação de Fundo a Fundo.
  2. **Localização e Peso em Alagoas (`488px`):**
     - Título `"LOCALIZAÇÃO E PESO EM ALAGOAS"`, badge mesorregião (`"Litoral · Capital"`).
     - Mini-mapa SVG usando `ALAGOAS_MAP_TIGHT_VIEWBOX` + `ALAGOAS_MAP_REGIONS` destacando o polígono do município selecionado em `#DEB03C` + cartão azul marinho lateral (`IBGE`, nome, `% de AL`, `"Apenas esfera municipal (sem Estado AL)"`).
     - Mini-barras comparativas `"VS MÉDIA DOS 102 MUNICÍPIOS"`: município selecionado (`#1`), referência (`#2` ou `#1`), e `"Média dos 102 mun."`.
- **Linha Inferior (`y: 732`, altura `370px`, 3 cards):**
  1. **Onde Foi o Recurso · Componentes SUS (`460px`):** barras por componente/bloco com valor e `%` + quadro `CÓD. 0 · Sem bloco informado pelo FNS`.
  2. **Variação Mês a Mês · Pra Cima e Pra Baixo (`448px`):** gráfico divergente mensal em `%` (verde `#3B8744` acima de 0, vermelho `#C82333` abaixo de 0) + pills `"▲ Maior alta: ..."` e `"▼ Maior queda: ..."`.
  3. **Top 5 Ações e Programas (`452px`):** ranking `01`–`05` com barras proporcionais e valor líquido + botão CTA `"Ver todos os {N} lançamentos de {Município} →"` (navega para aba `03` já filtrada para o município e período).

---

### Tela `03` — Lançamentos & Detalhe (`1440×1076`)

- **Barra de Filtros Combinados (`1392×104`, `#FFFFFF`):**
  - **Linha 1:** `PERÍODO INICIAL` (`de`) → `PERÍODO FINAL` (`ate`), `TERRITÓRIO` (`Todos (102 mun. + AL)`, `AL`, ou qualquer um dos 102 municípios), `MODALIDADE` (`Fundo a Fundo + Outros`, `Fundo a Fundo`, `Outros Pagamentos`), `BLOCO / COMPONENTE` (`Todos (incl. Sem bloco)` + opções dinâmicas de `GET /api/opcoes`), botão `"⚙ Filtros Avançados"` com badge `"+11 FNS"` (ou contagem de filtros ativos, abre Modal `07`), e botão `"↓ Exportar CSV"` (`GET /api/repasses/exportar.csv` com todos os filtros ativos).
  - **Linha 2:** campo de busca livre (`busca`: `"Buscar município, beneficiário, CPF/CNPJ, OB ou processo..."`), seletor de ordenação (`ordenarPor` + `direcao`: Maior/Menor valor líquido, Mais recente/antigo, Maior valor bruto, Município A-Z, Bloco, Modalidade), e faixa resumo `"7 meses · 12.225 lançamentos · R$ 2.082.037.361,23 (...)"`.
- **Layout Split-View (`y: 242`, altura `754px`):**
  1. **Tabela de Lançamentos (`864px`):**
     - Cabeçalho `#142B5B` texto `#DEB03C`: `OB / REGISTRO`, `DATA OB`, `DESTINO / BENEFICIÁRIO`, `MODALIDADE · BLOCO`, `VALOR LÍQUIDO`.
     - Linhas clicáveis (selecionada destacada em `#DCEAF7` com estrela `★`; registros `Sem bloco (cód. 0)` / Outros Pagamentos com destaque sutil `#F9EFC7` na tag).
     - Preserva nome e CPF/CNPJ de beneficiários PF e PJ conforme o contrato.
     - Rodapé com fonte + paginação real (`← Ant`, páginas, `Próx →`, `100 por página`, `deslocamento`/`limite` via `GET /api/repasses`).
  2. **Painel Detalhe do Pagamento (`512px`):**
     - Carregado via `GET /api/repasses/{id}` ao clicar em qualquer linha.
     - Cabeçalho `#142B5B`: `"DETALHE DO PAGAMENTO · {MÊS/ANO}"`, título `"OB {numero}"`, pill `"★ SELECIONADO · #{id}"`, badges de território, modalidade e esfera, e botão/ação para gerar **PDF 05 · Ficha do Pagamento / OB**.
     - Cartão Financeiro `#DEB03C`: `"VALOR LÍQUIDO CREDITADO"`, valor grande, `BRUTO`, `DESCONTOS`, resumo `"Pagamento em {data} · Parcela {parcela} · Portaria {portaria}"`.
     - Seção `01 · BENEFICIÁRIO E CLASSIFICAÇÃO`: Entidade, CPF/CNPJ, Esfera (explicitando `Estadual (AL — não somado a Maceió 2704302)` quando `AL`), Bloco, Ação (`código — nome`). Campos ausentes exibem `"—"`.
     - Seção `02 · DADOS BANCÁRIOS E PROCESSO`: Banco, Data OB, Agência, Portaria, Conta, Parcela, Processo, Proposta/Subprojeto.
     - Rodapé verde claro com fonte e `#id`.

---

### Tela `04` — Comparativo A × B (`1440×1076`)

- **Modo de Comparação (toggle `Entidades` / `Períodos` no card Lado A):**
  - **Modo Entidades:** compara `municipioA` × `municipioB` no mesmo período/modalidade (ex.: Maceió `2704302` × Fundo Estadual `AL`, ou dois municípios quaisquer).
  - **Modo Períodos:** compara `deA..ateA` × `deB..ateB` no mesmo território/modalidade (ex.: `2024` × `2025` em Alagoas ou em Maceió).
  - Controles inline para escolher Lado A, Lado B, modalidade e botão `"↓ PDF Comparativo"` (**PDF 03**).
- **Linha de 3 Cards Superiores (`y: 122`, altura `136px`):**
  1. **Card Lado A (`476px`, `#FFFFFF`):** badge `LADO A`, toggle `Entidades` / `Períodos`, nome da entidade/período, valor líquido `#1D70B8`, meta (`lanç. · Bruto · Ticket · Cobertura`).
  2. **Card Diferença `B − A` (`408px`, `#FCE4E4` se negativo / `#E1F2E3` se positivo):** valor absoluto da diferença (`-R$ 30.219.099,75`), pills `▼ -39,82%` (ou `▲ +...`), diferença de lançamentos (`-16 lanç.`), variação de ticket médio (`▲ Ticket +8,33%`).
  3. **Card Lado B (`476px`, `#F9EFC7`):** badge `LADO B`, nota `≠ Maceió (2704302)` quando `AL`, nome, valor líquido, meta.
- **Linha de Gráficos Divergentes (`y: 274`, altura `376px`):**
  1. **Gráfico Divergente Vertical — "Pra Cima e Pra Baixo" (`896px`):**
     - Eixo central `0` dourado (`#DEB03C`). Barras positivas para cima em verde (`#3B8744`) e negativas para baixo em vermelho/coral (`#C82333`), destacando o mês ativo (`JUL ★ ATIVO`).
     - No modo Entidades mostra a diferença mensal `B − A` ou variação mês a mês da série; no modo Períodos mostra a diferença mensal exata entre Período B e Período A mês a mês.
     - Rodapé com pills `"▲ Maior alta: ..."` e `"▼ Maior queda: ..."`.
  2. **Gráfico Divergente Horizontal (`480px`):**
     - Título `"DIFERENÇA B − A ({LADO B} VS {LADO A})"`, eixo vertical central `0%` (`#DEB03C`).
     - 6 barras horizontais divergentes (esquerda vermelho `#C82333`, direita verde `#3B8744`): `Valor Líquido`, `Valor Bruto`, `Lançamentos`, `Descontos`, `Ticket médio`, `Preservação`.
     - Caixa azul suave `#EEF5FC` com síntese prática gerada automaticamente dos números reais.
- **Tabela Comparativa por Indicador / Bloco (`y: 666`, `1392×330`):**
  - Colunas: `INDICADOR / BLOCO`, `LADO A`, `LADO B`, `DIFERENÇA (B − A)`, `VARIAÇÃO` (pills coloridas verde/vermelho).
  - Linhas: blocos do recorte + `Valor Bruto Total`, `Descontos Retidos`, `Ticket Médio por Lançamento`, `Preservação Líquida (Líquido / Bruto)` e linha separada de `Sem bloco informado` / `Outros` quando presente.

---

### Tela `05` — Fontes, Cobertura, Sync & PDF (`1440×1076`)

- **Card Matriz de Cobertura Mensal (`824×420`):**
  - Título: `"COBERTURA MENSAL DA BASE · 3 ESTADOS"`, legenda dos 3 estados reais:
    - `✓` **Coberto (com pag.)** (`#3B8744` / `#E1F2E3`)
    - `0` **Consultado · 0 pag. (sem lacuna)** (`#1D70B8` / `#EEF5FC`)
    - `✕` **Ausente (fora da base e dos totais)** (`#C82333` / `#FCE4E4`)
  - Matriz interativa `ANO · SÉRIE` × `JAN..DEZ` alimentada por `GET /api/cobertura`, com seletor/filtro de anos e destaque `★` na competência atualmente selecionada, além de 3 cartões-resumo no rodapé (ex.: meses com 0 pag., anos/meses ausentes, mês ativo 100% coberto).
- **Card Atualização com o Portal FNS (`552×420`):**
  - Badge de estado ao vivo (`OCIOSO`, `● EM ANDAMENTO`, `✓ CONCLUÍDA`, `✕ FALHOU`) vindo de `GET /api/atualizacoes`.
  - Inputs `MÊS INICIAL` (`de`) e `MÊS FINAL` (`ate`) + checkboxes `Fundo a Fundo` (`2`) e `Outros Pagamentos` (`3`).
  - Botão `"↻ Atualizar dados do Portal FNS"` (`POST /api/atualizacoes`, tratando `202 Accepted` e `409 Conflict` com elegância).
  - Painel `#142B5B` **"PROGRESSO AO VIVO"**: barra dourada `#DEB03C`, percentual (`periodosConsultados / periodosSolicitados`), `"Consultando agora: {periodoEmConsulta} · {modalidade}"`, `"Gravados nesta sessão: {registrosGravados}"`, `"Total salvo na base local: ..."`, e nota verde `"✓ Consultas sem internet continuam funcionando em paralelo"`. Polling automático enquanto `EM_ANDAMENTO`, recarregando dados da tela ao concluir.
- **Card Base de Dados Oficial · FNS — Consulta Detalhada (`824×438`):**
  - Badge `"Base local ativa"` (`#E1F2E3`).
  - Cartão principal com dados reais de `GET /api/fontes`: quantidade total de pagamentos salvos, período disponível (`de` a `ate`), contagem por modalidade (`Fundo a Fundo` e `Outros Pagamentos`), data da última atualização concluída.
  - Bloco `"STATUS DO PERÍODO ATUAL"`: mostra cobertura real do recorte ativo (`GET /api/cobertura/recorte`) — se 100% completo mostra caixa verde; se houver faltantes mostra alerta âmbar/vermelho com lista dos meses ausentes.
- **Card Prévia de Relatório e PDF (`552×438`):**
  - Seletor dos **5 modelos oficiais V3** (`Resumido`, `Detalhado`, `Comparativo`, `Município`, `Ficha OB`) com mini-prévia A4 em tempo real refletindo os filtros e números ativos do sistema.
  - Botões de ação: `"↓ Gerar PDF / Visualizar A4"` e `"⎙ Imprimir Relatório"` (abre a folha A4 limpa preparada com `@media print` — ver Seção 7).

---

### Modal `06` — Card do Mês (Clique em uma barra da Evolução Mensal)

- **Gatilho:** clicar em qualquer mês na Evolução Mensal da aba `01 Visão Geral` ou `02 Município` (animação `240ms spring: scale 0.96 → 1.0 + fade`).
- **Cabeçalho `#142B5B`:** badge `"★ MÊS SELECIONADO"`, título `"Pagamentos que entraram em {Mês} de {Ano}"`, total geral do mês em todas as modalidades (`R$ ... · {N} pagamentos`), botão `"✕ Fechar"` (e tecla `Esc`).
- **Abas de Filtro Rápido do Modal:**
  - `Todos os grupos ({total})`
  - `Fundo Estadual AL ({qtd} · R$ ...)`
  - `Municípios ({qtd} · R$ ...)`
  - `Outros Pagamentos ({qtd} · R$ ...)`
- **3 Colunas Agrupadas por Origem** (carregadas em paralelo para o mês clicado):
  1. **Coluna 01 (`#DEB03C` header / `#FFF9E7`):** `01 · FUNDO A FUNDO · ESFERA ESTADUAL` — `"Fundo Estadual de Saúde (AL)"`, valor total, `% do mês`, nota `"Separado de Maceió (2704302)"`, top 4 pagamentos clicáveis + `"+ {N} demais pagamentos do Fundo Estadual (AL)"`.
  2. **Coluna 02 (`#1D70B8` header / `#EEF5FC`):** `02 · FUNDO A FUNDO · ESFERA MUNICIPAL` — `"Municípios de Alagoas (102)"`, valor total, `% do mês`, top 4 pagamentos clicáveis + `"+ {N} demais pagamentos municipais"`.
  3. **Coluna 03 (`#C82333` header / `#FDF2F2`):** `03 · OUTROS PAGAMENTOS · EMPRESAS E PESSOAS` — `"Outros Pagamentos Diretos"`, valor total, contagem de `Sem bloco informado`, top 4 pagamentos (incluindo PJ e PF) clicáveis + `"+ {N} demais registros de Outros Pagamentos"`.
- **Interatividade:**
  - Clicar em qualquer item abre diretamente o detalhe do pagamento (na aba `03 Lançamentos` / `M04 Detalhe`) com `GET /api/repasses/{id}`.
  - Rodapé: status de cobertura do mês (`✓ {Mês/Ano}: 100% coberto · 0 ausentes`), botão `"↓ Exportar CSV do Mês"` (`GET /api/repasses/exportar.csv?ano=...&mes=...`) e botão `"Ver todos em Lançamentos →"` (fecha o modal e abre a aba `03` filtrada para aquele mês).

---

### Modal `07` — Filtros Avançados FNS (Todos os 11 Filtros Dedicados)

- **Gatilho:** clicar em `"⚙ Filtros Avançados (+11 FNS)"` na barra da aba `03 Lançamentos` (ou Mobile `M03`).
- **Cabeçalho `#142B5B`:** `"Filtros Avançados de Pesquisa FNS"`, subtítulo `"Combine livremente filtros do mesmo campo (OU) e entre campos diferentes (E)"`, botão `"✕ Fechar"`.
- **Faixa de Chips Ativos:** `"FILTROS ATIVOS ({N}):"` com pills removíveis individualmente (`×`) + link `"Limpar todos"`.
- **3 Colunas Estruturadas cobrindo os 11 novos parâmetros da API:**
  1. **Coluna `01 · CLASSIFICAÇÃO SUS (OPÇÕES DINÂMICAS)` (Header `#DEB03C`):**
     - **(1) `componente` (múltipla escolha — chips dinâmicos de `GET /api/opcoes`):** ex. `ATENÇÃO PRIMÁRIA`, `VIGILÂNCIA EM SAÚDE`, `ASSISTÊNCIA FARMACÊUTICA`, `MÉDIA E ALTA COMPLEXIDADE`.
     - **(2) `acao` (múltiplo — código ou nome, busca + sugestões dinâmicas de `GET /api/opcoes`):** ex. `61659`, `62113`.
     - **(3) `esfera` (múltipla escolha — chips dinâmicos de `GET /api/opcoes`):** `Estadual`, `Municipal`, `Federal`, `Privada`, `Particular (PF)`.
  2. **Coluna `02 · BENEFICIÁRIO & DOCUMENTAÇÃO` (Header `#1D70B8`):**
     - **(4) `documento` (CPF / CNPJ / UG — repetível por vírgula/tag):** aceita com ou sem pontuação.
     - **(5) `entidade` (Nome / Razão Social):** busca parcial insensível a acentos e maiúsculas.
     - **(6) `processo` (Número do Processo — repetível):** aceita formatado ou apenas dígitos.
     - **(7) `proposta` (Número da Proposta / Subprojeto — repetível):** aceita com ou sem pontuação.
  3. **Coluna `03 · ORDEM BANCÁRIA, PORTARIA & DATAS` (Header `#C82333`):**
     - **(8) `ordemBancaria` (repetível — várias OBs em OU):** ex. `026333, 805483`.
     - **(9) `portaria` (repetível — correspondência exata):** ex. `6532, 6824`.
     - **(10) `dataObDe` (Data OB Inicial — `AAAA-MM-DD`).**
     - **(11) `dataObAte` (Data OB Final — `AAAA-MM-DD`).**
     - Nota explicativa: `"Filtra pela data exata do crédito da Ordem Bancária, diferente da competência mensal (mês/ano)."`
- **Rodapé:** nota `"Todos os 11 filtros funcionam juntos em Lançamentos, Dashboard, Mapa, Ranking, Exportação CSV e Relatórios PDF"`, botão `"Limpar filtros"` e CTA `"Aplicar filtros →"` (`#DEB03C`).

---

## 5. Detalhamento Mobile (`M01` a `M08` · Viewport `390px`)

| Tela | Equivalente Desktop | Adaptação Responsiva Fiel ao FigCraft `V7.1.6 Mobile` |
| --- | --- | --- |
| **`M01 · Visão Geral & Mapa AL`** | Aba `01` | Hero compacto (`#142B5B`) + grid 2 colunas (`Valor Bruto` / `Descontos`) + Card Mapa compacto (contorno AL à esquerda + cartão `ESTADO · AL` à direita + resumo Top 5 em 2 linhas abaixo) + Evolução 2025 (12 barras `J..D` com badge `"Toque no mês → card"`) + nota fonte + Bottom Nav (`01 Geral` ativo). |
| **`M02 · Dashboard do Município`** | Aba `02` | Seletor `#F9EFC7` `"MUNICÍPIO (1 DE 102 · SEM ESTADO AL)"` com badge `#1 de 102` + Hero do município + Evolução empilhada compacta com linha de média + Card `COMPONENTES SUS & TOP AÇÕES` (incl. `Sem bloco informado (0)`) + Card `ALTAS E QUEDAS` com pills `▲ Out +59%`, `▼ Ago -32%`, botão `↓ PDF` e Top 3 ações. |
| **`M03 · Lançamentos & Período`** | Aba `03` (lista) | Card de filtros empilhado (`PERÍODO INICIAL → PERÍODO FINAL`, input busca + `⚙ +11` + `↓ CSV` + faixa resumo em `#142B5B`) + lista em cards clicáveis (destaque `#DCEAF7` no selecionado, `#F9EFC7` e pill `Sem bloco (0)` nos sem bloco). Toque no card abre `M04`. |
| **`M04 · Detalhe do Pagamento`** | Aba `03` (painel) | Tela/drawer full-height com header `#142B5B` (`← Voltar`, `OB 026333`, pill `#107339`), cartão `#DEB03C` do valor líquido, card `01 · BENEFICIÁRIO E CLASSIFICAÇÃO`, card `02 · DADOS BANCÁRIOS E PROCESSO`, ação `↓ PDF OB`, e bloco autoral compacto de Yuri Henrique. |
| **`M05 · Comparativo A × B`** | Aba `04` | Grid 2 colunas (`LADO A` branco / `LADO B` `#F9EFC7`) + card full-width `DIFERENÇA (B − A)` + gráfico divergente vertical `PRA CIMA E PRA BAIXO` + card `RESUMO DAS VARIAÇÕES (B − A)` com valor e badge percentual por indicador. |
| **`M06 · Fontes, Sync, PDF & Créditos`** | Aba `05` | Card `COBERTURA · 3 ESTADOS REAIS` (3 faixas empilhadas: verde, azul, vermelho) + card `#142B5B` `ATUALIZAÇÃO COM O PORTAL FNS` com barra dourada + card `BASE OFICIAL FNS & RELATÓRIO PDF` com botões de PDF + card autoral completo `Projeto desenvolvido por Yuri Henrique` (`Portfólio ↗`, `GitHub ↗`, `LinkedIn ↗`). |
| **`M07 · Card do Mês`** | Modal `06` | Bottom sheet (`370px`, header `#142B5B` + `✕`), pills de filtro (`Todos`, `Estado AL`, `Municípios`, `Outros`), 3 blocos empilhados verticalmente (`01 Estado AL`, `02 Municípios`, `03 Outros`) + rodapé `↓ CSV do Mês` e `Ver todos →`. |
| **`M08 · Filtros Avançados FNS`** | Modal `07` | Bottom sheet full-height com as 3 seções empilhadas (`01 CLASSIFICAÇÃO SUS`, `02 BENEFICIÁRIO & DOCUMENTOS`, `03 ORDEM BANCÁRIA, PORTARIA & DATAS`) + barra fixa inferior `Limpar` e `Aplicar filtros →`. |

---

## 6. Especificação de Animações e Micro-Interações (`V7.1.3 · Animações`)

1. **`A01` — Reflexo de Brilho na Logo YH (Shimmer Sweep):**
   - Ciclo contínuo GPU: `2.2s` sweep + `2.8s` pausa (`5s` total); hover dispara sweep imediato.
   - Pseudo-elemento `::after` com `linear-gradient(118deg, transparent 30%, rgba(253,230,138,0.45) 47%, rgba(255,255,255,0.85) 50%, rgba(253,230,138,0.45) 53%, transparent 70%)`.
   - Recorte exato no sinete octogonal: `clip-path: polygon(28% 6%, 72% 6%, 94% 28%, 94% 72%, 72% 94%, 28% 94%, 6% 72%, 6% 28%)` — o brilho **nunca** vaza fora do octógono.
2. **`A02` — Bandeira de Alagoas em Tecido Real (Canvas 2D HiDPI 60fps):**
   - `24–40` fatias verticais presas ao mastro (`u ∈ [0, 1]`), ciclo `2.4s` via `requestAnimationFrame`.
   - Equação de onda harmônica dupla: `dy(u, t) = A · u^1.15 · [sin(2π·1.15·u − ωt) + 0.28·sin(2π·2.3·u − 1.5ωt)]` com sombreado de dobras proporcional à derivada `d(dy)/du`.
   - Hover acelera suavemente a brisa (`ω × 1.35`).
   - Com `prefers-reduced-motion: reduce`, desativa o loop e renderiza o quadro estático limpo (`ALAGOAS_FLAG_SVG` / fase `Q2`).
3. **`A03` — Física Tátil Neo-Pop e Acessibilidade:**
   - **Botões e Cards clicáveis:** repouso `transform: translate(0, 0); box-shadow: 4px 4px 0 #22281E`; hover `translate(-2px, -2px); box-shadow: 6px 6px 0 #22281E`; press `:active` `translate(2px, 2px); box-shadow: 1px 1px 0 #22281E` (`120ms cubic-bezier(0.2, 0.8, 0.2, 1)`).
   - **Evolução Mensal → Card do Mês:** hover eleva a barra com tooltip (`140ms`); clique abre o modal com `240ms spring` (`scale(0.96) → 1.0 + fade`).
   - **Mapa de Alagoas:** hover `120ms`, polígono ativo → `#DEB03C`, borda `2.5px`, demais suavizam para `opacity: 0.8`, tooltip instantâneo `#142B5B`.
   - **Abas Fichário & Botões Yuri:** aba inativa sobe `-3px` no hover (`#F9EFC7`); botões de link autoral sobem `-3px` com sombra `6px` e seta `↗` transladando `translate(2px, -2px)`.
   - **Foco por Teclado:** `outline: 3px solid #1D70B8; outline-offset: 2px` (`:focus-visible`).

---

## 7. Especificação dos 5 Modelos de Relatório PDF A4 (`Relatórios de PDFs · V3`)

Todos os 5 modelos seguem o formato **A4 (`794×1123`, `210mm × 297mm`)** com estrutura padronizada limpa (pronta para prévia na interface e impressão/PDF nativo via `window.print()` com `@page { size: A4 portrait; margin: 0; }`):

- **Cabeçalho A4 padrão (`#142B5B`, `104px`, filete tricolor Alagoas no topo opcional):** Logo YH (`#FFFFFF`/clara) + pill de tipo de relatório (`#DEB03C`, `#C82333`, `#3B8744`) + título principal + subtítulo do recorte; à direita: `"FNS REPASSES · ALAGOAS"`, `"Emitido: DD/MM/AAAA · HH:MM"`, badge `"Página X de Y"`.
- **Rodapé A4 padrão (`#EEE7D6`, `58px`):** Logo YH + `"FNS Repasses Alagoas · Projeto desenvolvido por Yuri Henrique"` + `"Fonte: FNS — Consulta Detalhada · Gerado em DD/MM/AAAA · {Tipo}"` + `"Página X de Y"`.
- **Regra de integridade em PDFs:** nunca omitir filtros ativos, sempre indicar cobertura real (`faltantes` se houver), sempre separar `AL` de `Maceió (2704302)`, e preservar `"Sem bloco informado pelo FNS"` e `"—"`.

| Modelo | Título no Cabeçalho A4 | Onde é acionado | Conteúdo e Blocos Exatos |
| --- | --- | --- | --- |
| **`PDF 01 · Resumido`** (1 pág.) | `RELATÓRIO RESUMIDO · A4` — **Relatório Executivo de Repasses FNS** | Aba `05 Fontes & PDF` (`↓ Gerar PDF Resumido`) | 1) Caixa `FILTROS ATIVOS DO RECORTE` + cobertura real; 2) 4 KPIs (`Total Líquido`, `Valor Bruto`, `Descontos Retidos`, `Lançamentos`); 3) `01 · PRINCIPAIS DESTINOS EM ALAGOAS` (nota territorial `AL ≠ Maceió` + tabela Top 7); 4) Grid 2 colunas: `02 · EVOLUÇÃO MENSAL` (SVG 12 barras) + `03 · BLOCOS DE FINANCIAMENTO` (incl. `Sem bloco informado`); 5) `04 · SÍNTESE EXECUTIVA DO RECORTE` (3 bullets automáticos + fonte). |
| **`PDF 02 · Detalhado`** (Multi-pág.) | `RELATÓRIO DETALHADO · MULTI-PÁGINA` — **Relatório Analítico de Lançamentos FNS** | Aba `05 Fontes & PDF` (`⎙ Imprimir Detalhado`) e Aba `03 Lançamentos` | 1) Caixa `INTERVALO / MODALIDADE / TERRITÓRIO / CLASSIFICAÇÃO E DOCUMENTOS` + cobertura + total geral; 2) Tabela analítica paginada (5 colunas: `OB / DATA`, `DESTINO · BENEFICIÁRIO / CNPJ`, `MOD. / BLOCO / AÇÃO`, `BANCO / AG. / CONTA`, `VALOR LÍQUIDO` + `Desc`) com `thead { display: table-header-group; }` e `tr { break-inside: avoid; }`; 3) Linha de `Subtotal desta página` + `TOTAL GERAL DO RECORTE`; 4) Caixa `RESUMO DA EMISSÃO`. |
| **`PDF 03 · Comparativo A × B`** (1 pág.) | `RELATÓRIO COMPARATIVO · A4` — **Comparativo Lado a Lado (A × B)** | Aba `04 Comparativo` (`↓ PDF Comparativo`) e Aba `05 Fontes & PDF` | 1) 3 cards lado a lado (`LADO A`, `DIFERENÇA (B − A)` com pills de variação, `LADO B`); 2) `01 · VARIAÇÃO MÊS A MÊS (PRA CIMA = ALTA · PRA BAIXO = QUEDA)` (gráfico divergente SVG); 3) Tabela `INDICADOR / BLOCO × LADO A × LADO B × DIFERENÇA × VAR.`; 4) `02 · SÍNTESE EXECUTIVA DO COMPARATIVO` (6 linhas descritivas: Volume, Ticket Médio, Descontos e Preservação, Sazonalidade, Cobertura, Fonte e Emissão). |
| **`PDF 04 · Relatório do Município`** (1 pág.) | `RELATÓRIO DO MUNICÍPIO · A4` — **Raio-X Municipal — {Município} ({IBGE})** | Aba `02 Município` (`↓ PDF do Município`), Mobile `M02` (`↓ PDF`) e Aba `05` | 1) Caixa `MUNICÍPIO E RECORTE SELECIONADO` (com posição `#X de 102`, `% do total municipal`, `"Apenas esfera municipal (sem Fundo Estadual AL)"` e cobertura); 2) 4 KPIs municipais; 3) `01 · EVOLUÇÃO MENSAL (EMPILHADO + MÉDIA)` (SVG); 4) Grid 2 colunas: `02 · COMPONENTES SUS` (incl. `CÓD. 0 · Sem bloco`) + `03 · TOP 5 AÇÕES E POSIÇÃO EM ALAGOAS` (com barras comparativas vs `#1`/`#2` e `Média 102 mun.`); 5) `04 · SÍNTESE EXECUTIVA E SAZONALIDADE` (pills `▲ Maior alta` / `▼ Maior queda` + 4 bullets automáticos). |
| **`PDF 05 · Ficha do Pagamento / OB`** (1 pág.) | `FICHA DO PAGAMENTO · OB` — **Comprovante de Repasse — OB {num}** | Aba `03 Lançamentos` (painel detalhe), Mobile `M04`, Modal `06` e Aba `05` | 1) Bloco Hero: `ORDEM BANCÁRIA (OB)`, `#id`, competência, pills (Modalidade, Esfera, Parcela) + cartão `#DEB03C` `VALOR LÍQUIDO CREDITADO` (Bruto + Desc.); 2) `01 · BENEFICIÁRIO E DESTINO TERRITORIAL`; 3) `02 · CLASSIFICAÇÃO ORÇAMENTÁRIA E SUS`; 4) `03 · DADOS BANCÁRIOS E DOCUMENTAÇÃO OFICIAL` (`#EEF5FC`: Banco, OB, Agência, Data OB, Conta, Portaria, Processo, Proposta); 5) `04 · CONTEXTO DESTE PAGAMENTO NO MÊS` (3 cards: `% no destino`, `% no total de Alagoas`, `Preservação Líquida`). |

---

## 8. Mapeamento Exato de Componentes para a API (`CONTRATO-API-FRONTEND.md`)

| Componente / Tela | Endpoint(s) | Parâmetros e Regras de Integração |
| --- | --- | --- |
| **Header — Status local** | `GET /api/saude` | `{ estado: "ok" }` → pill verde `"Base local · Funciona sem internet"`. Se offline/erro → banner amigável de reconexão. |
| **Header — Resumo da Base & Aba `05` Base Oficial** | `GET /api/fontes` | `fnsMensal.competencias`, `fnsMensal.quantidadeRepasses`, `modalidades[]` (`de`, `ate`, `ultimaAtualizacao`). Não somar `fnsAnual` nem `cguMensal`. |
| **Seletores globais, Aba `02` (102 mun.), Aba `03` e Modal `07`** | `GET /api/opcoes` | Passar filtros ativos (`de`, `ate`, `tipoConsulta`, `municipio`) para receber `blocos`, `componentes`, `acoes`, `esferas`, `tiposRepasse` contextualizados. `municipios` (102) e `fundoEstadual` (`AL`) sempre completos. |
| **Aba `01` — 4 KPIs + variações** | `GET /api/totais` + `GET /api/cobertura/recorte` | Chamada principal no recorte ativo + chamadas auxiliares de referência (mesmo mês do ano anterior e mês anterior) para badges `vs ano ant.` e `vs mês ant.`. |
| **Aba `01` — Mapa Coroplético (21 regiões + Inset AL) & Ranking Top 7** | `GET /api/resumo/municipios` | Agrega os 102 municípios nos 21 polígonos de `frontend/js/alagoas-map-data.js` via `getRegiaoPorMunicipio(item.codigoMunicipio)`. O item `codigoMunicipio === 'AL'` alimenta exclusivamente o card `"Fora do Mapa Municipal"` e a linha estadual do Ranking Top 7. |
| **Aba `01` — Evolução Mensal & Blocos** | `GET /api/resumo` | Para a Evolução do ano selecionado, consultar `ano={ano}&tipoConsulta={...}` (sem restringir a um único mês); para os Blocos do recorte, agrupar o resultado do recorte ativo por `bloco` preservando `"Sem bloco informado pelo FNS"`. |
| **Aba `02` — Dashboard do Município** | `GET /api/totais`, `GET /api/resumo`, `GET /api/resumo/municipios`, `GET /api/repasses`, `GET /api/cobertura/recorte` | Sempre com `municipio={codigoIbge7}` (somente 1 dos 102). `GET /api/resumo/municipios` sem filtro de município calcula a posição `#X de 102`, `% do total municipal` (excluindo `AL` da média dos 102) e comparativo vs `#1`/`#2`. Componentes SUS e Top 5 Ações agregados a partir de `GET /api/repasses` do município no recorte (com `detalhes.componente`/`detalhes.acao`) ou `GET /api/opcoes` + `GET /api/totais` por componente/ação. |
| **Aba `03` — Tabela Paginada & Busca** | `GET /api/repasses` | Envia todos os filtros comuns + 11 filtros avançados + `busca`, `ordenarPor`, `direcao`, `limite=100`, `deslocamento`. |
| **Aba `03` — Painel Detalhe & `M04` & `PDF 05`** | `GET /api/repasses/{id}` | Carrega `LinhaRepasse` completo (`repasse.detalhes`: `entidade`, `cnpjOuCpfEntidade`, `esferaAdministrativa`, `numeroOrdemBancaria`, `dataOrdemBancaria`, `banco`, `agencia`, `conta`, `portaria`, `processo`, `proposta`, `componente`, `acao`, `codigoAcao`, `parcela`, etc.). |
| **Exportação CSV (Aba `03` e Modal `06`)** | `GET /api/repasses/exportar.csv` | Download direto preservando todos os filtros ativos, `busca`, `ordenarPor` e `direcao`. |
| **Aba `04` — Comparativo A × B & `PDF 03`** | `GET /api/comparacao` | Envia filtros compartilhados + `*A` (`municipioA` ou `deA`/`ateA`) e `*B` (`municipioB` ou `deB`/`ateB`). Usa `ladoA`, `ladoB` e `diferenca` (`ladoB - ladoA`). |
| **Aba `05` — Matriz de Cobertura 3 Estados** | `GET /api/cobertura` | Mapeia todas as competências gravadas (`quantidade > 0` → `✓`; `quantidade === 0` → `0`; não presente no intervalo → `✕`). |
| **Aba `05` — Atualização Portal FNS** | `POST /api/atualizacoes` + `GET /api/atualizacoes` | `POST` com `de`, `ate` e `tipoConsulta` repetível; polling em `GET /api/atualizacoes` a cada `1.5s–2s` enquanto `estado === 'EM_ANDAMENTO'`. |
| **Modal `06` — Card do Mês** | `GET /api/totais`, `GET /api/repasses`, `GET /api/cobertura/recorte` | Consultado para `ano={ano}&mes={mes}` (todas as modalidades, ou respeitando o município se aberto da aba `02`), separando visualmente: (1) `tipoConsulta=2 & municipio=AL`, (2) `tipoConsulta=2 & tipoRepasse=MUNICIPAL`, (3) `tipoConsulta=3`. |
| **Modal `07` — 11 Filtros Avançados FNS** | `GET /api/opcoes` + todos os endpoints de consulta | Mapeia exatamente: `componente`, `acao`, `esfera`, `documento`, `entidade`, `processo`, `proposta`, `ordemBancaria`, `portaria`, `dataObDe`, `dataObAte`. Múltiplos valores do mesmo campo = parâmetros repetidos (`OU`); campos distintos = `E`. |

---

## 9. Geometria do Mapa e Bandeira de Alagoas (`frontend/js/alagoas-map-data.js`)

O módulo ES já está pronto e validado em `/Users/brito/Desktop/FNSSystem /frontend/js/alagoas-map-data.js`, exportando:

- `ALAGOAS_MAP_VIEWBOX` (`'0 0 792 366'`) e `ALAGOAS_MAP_TIGHT_VIEWBOX` (`'28 56 524 268'`);
- `ALAGOAS_MAP_SHADOW_PATH` (sombra rígida oficial de Alagoas extraída de `Map AL Offset Shadow`);
- `ALAGOAS_MAP_REGIONS` (**21 polígonos reais** sem lacunas nem sobreposições extraídos diretamente do FigCraft `V7.1.6`, com `id`, `nome`, `mesorregiao`, `isCapital`, `destaquePrincipal`, `municipiosIbge[]`, `centroid: {x, y}` e `path` SVG exato);
- `MUNICIPIOS_ALAGOAS` (**todos os 102 municípios** de `municipios-al.tsv` mapeados 1:1 com código IBGE de 7 dígitos, nome oficial, `regiaoId` e `mesorregiao`);
- `FUNDO_ESTADUAL_AL` (metadados separados do Fundo Estadual `AL`, `foraDoMapaMunicipal: true`);
- `getMunicipioAlagoas(codigoIbgeOuNome)` e `getRegiaoPorMunicipio(codigoIbgeOuNome)` (aceita IBGE 7 dígitos, IBGE 6 dígitos, nome com ou sem acento; retorna explicitamente `null` para `'AL'` / `'Fundo Estadual'` garantindo a separação `AL ≠ Maceió 2704302`);
- `ALAGOAS_MAP_CHOROPLETH_SCALE`, `ALAGOAS_MAP_COLORS`, `ALAGOAS_MAP_GEO_LABELS`, `ALAGOAS_MAP_CALLOUTS`;
- `ALAGOAS_FLAG_COLORS` e `ALAGOAS_FLAG_SVG` (SVG limpo `150×110` nas cores oficiais `#C82333`, `#FFFFFF`, `#1D70B8` + brasão dourado `#DEB03C`, pronto tanto para fallback estático quanto para a textura da animação de bandeira em tecido Canvas 2D HiDPI `A02`).
