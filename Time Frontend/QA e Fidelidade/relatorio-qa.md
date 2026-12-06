# Relatório de QA Ponta a Ponta & Fidelidade Visual — FNS Repasses (Alagoas)

- **Fase:** Fase 3 — Integração Real com Back-End + Auditoria Visual FigCraft V7.1.6 / PDFs V3
- **Data da validação:** 06/12/2026
- **Ambiente testado:**
  - Back-end real: `Projeto FNS Repasses/target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0` (somente leitura; **452.922 lançamentos**, **552 meses-modalidade**, jan/2004–dez/2026)
  - Proxy/Front-end local: `frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765`
  - Navegador headless real: Chromium (`1440×1020` Desktop e `390×844` Mobile `@2x`) via CDP
- **Resultado consolidado:** **APROVADO 100%** (0 `console.error`, 0 `console.warn`, 0 `pageerror`, 0 HTTP `>= 400`, 0 falhas de rede em 92 chamadas reais de API, 0 overflow horizontal em todas as 5 abas Desktop e Mobile).

---

## 1. Validação de Endpoints via Proxy (`http://127.0.0.1:5173`)

Todos os 14 endpoints consumidos pela interface responderam **HTTP 200** pelo proxy sem erros CORS ou HTTP 400:

| Rota | Status | Resumo Validado |
|---|---|---|
| `GET /` | **200** | HTML `13.163 bytes`, UTF-8 |
| `GET /api/saude` | **200** | `{"estado": "ok"}` |
| `GET /api/fontes` | **200** | `fnsMensal`, `fnsAnual`, `cguMensal` (base local ativa) |
| `GET /api/cobertura` | **200** | `552` competências-modalidade gravadas |
| `GET /api/cobertura/recorte?de=2025-01&ate=2025-12` | **200** | `cobertos` / `faltantes` (`0` ausentes em 2025) |
| `GET /api/opcoes?de=2025-07&ate=2025-07` | **200** | `tiposConsulta`, `municipios`, `esferas`, `componentes`, `acoes`, `fundoEstadual`, `blocos`, `tiposRepasse` |
| `GET /api/totais?de=2025-07&ate=2025-07` | **200** | `quantidade`, `brutoCentavos`, `descontoCentavos`, `liquidoCentavos` |
| `GET /api/resumo?de=2025-01&ate=2025-12` | **200** | `61` agregações mensais/bloco |
| `GET /api/resumo/municipios?de=2025-07&ate=2025-07` | **200** | `103` entidades (`102` municípios + `AL` isolado) |
| `GET /api/repasses?de=2025-07&ate=2025-07&limite=5` | **200** | `total=2.458`, paginação ativa, `itens=5` |
| `GET /api/repasses/106315` | **200** | Detalhe completo da OB (`id`, `ano`, `mes`, `tipoConsulta`, `repasse`) |
| `GET /api/comparacao?deA=2025-06&ateA=2025-06&deB=2025-07&ateB=2025-07` | **200** | `ladoA`, `ladoB`, `diferenca` |
| `GET /api/atualizacoes` | **200** | Estado `PRONTO` sem concorrência |
| `GET /api/repasses/exportar.csv?de=2025-07&ate=2025-07&municipio=AL` | **200** | `text/csv; charset=utf-8` (`21` linhas: cabeçalho + 20 lançamentos do Estado AL, sem `limite`) |

---

## 2. Validação Funcional Ponta a Ponta (Navegador Headless Real)

| Área / Fluxo | Status | Comprovação Real |
|---|---|---|
| **Console / Rede global** | **PASS** | `0` `console.error`, `0` `console.warn`, `0` `pageerror`, `0` HTTP `>= 400` em `92` requisições de API |
| **01 Visão Geral** | **PASS** | KPIs reais em BRL (`R$ 4.130.524.022,28` líquido · `R$ 4.204.847.813,50` bruto · `R$ 74.323.791,22` descontos · `22.456` pagamentos), Mapa Coroplético SVG com **21 polígonos** + Inset Card isolado (`Fundo Estadual de Saúde · R$ 884.560.369,19 · 21,4% · ≠ Maceió`), Top 7 destinos, Evolução Mensal (12 barras clicáveis) e Blocos com callout `CÓD. 0` único |
| **06 Card do Mês** | **PASS** | Clique na barra de Julho/2025 abriu `#modal-card-mes` (`aria-hidden="false"`) com **3 colunas reais**: `01 Fundo Estadual (AL) · 20 pag.`, `02 Municípios de Alagoas (102) · 2.324 pag.` e `03 Outros Pagamentos Diretos · 114 pag.` + ações `Exportar CSV do Mês` e `Abrir Lançamentos deste Mês →` |
| **02 Município** | **PASS** | Seletor `#mun-select` contém exatamente **102 municípios** (`hasAL: false`), Maceió (`2704302`) carregado com `R$ 843.873.714,22` (`#1 de 102`), Evolução Empilhada + linha de Média (`R$ 70,3 mi`), Mapa de Localização, Comparativo vs Média dos 102, Componentes SUS, Gráfico Divergente e Top 5 Ações |
| **03 Lançamentos** | **PASS** | Tabela com 50 registros/página, detalhe completo via `GET /api/repasses/115945` (`OB 068666`, `R$ 13.769,51`, CNPJ, banco, agência, conta, processo, portaria), ordenação por valor líquido (`#115945` → `#113251`), paginação (página `2` → `#103114`), link `Exportar CSV` sem `limite` (`/api/repasses/exportar.csv?de=2025-01&ate=2025-12&ordenarPor=periodo&direcao=desc`) |
| **07 Filtros Avançados FNS** | **PASS** | Todos os **11 filtros dedicados** renderizados em 3 colunas (Grupo/Componente, Ação, Esfera, CPF/CNPJ/UG, Entidade, Processo, Proposta, OB, Portaria, Data OB De/Até). Teste real filtrando `Esfera = ESTADUAL` retornou exatamente **206 lançamentos · R$ 884.560.369,19** (idêntico ao Inset Card da Visão Geral) com chip removível ativo |
| **04 Comparativo** | **PASS** | `GET /api/comparacao` real (`2024 × 2025`), cards Lado A (`R$ 3.616.400.576,42`) × Lado B (`R$ 4.130.524.022,28`), diferença `+R$ 514.123.445,86` (`▲ +14,22%` verde `rgb(59, 135, 68)` / `-1.649 lanç.` vermelho `rgb(155, 28, 38)`), gráficos divergentes vertical e horizontal + tabela por bloco |
| **05 Fontes & PDF** | **PASS** | Card limpo `FNS — Consulta Detalhada (Alagoas)` (`452.922 pagamentos salvos`), Matriz de Cobertura em 3 estados (`✓ Coberto`, `0 Consultado · 0 pag.`, `✕ Ausente`), formulário de atualização FNS e Central de 5 Modelos PDF V3 |
| **Prévias PDF V3 (A4)** | **PASS** | Testados **4 de 5 modelos** (`PDF 01 Resumido`, `PDF 03 Comparativo`, `PDF 04 Município`, `PDF 05 Ficha da OB`): todos abriram com `aria-hidden="false"`, 1 folha A4 limpa, zero `NaN`/`undefined` e zero termos internos |
| **Linguagem Limpa & Rodapé** | **PASS** | Zero ocorrências de `"SQLite"`, `":8765"`, `"Procedência/Isolamento"`, `"nunca somar com os totais"` ou `"Regras de segurança do relatório"` em todas as 5 abas e PDFs. Rodapé autoral validado: `Projeto desenvolvido por Yuri Henrique` + `Portfólio ↗`, `GitHub ↗`, `LinkedIn ↗` (sem `@`) |

---

## 3. Checklist Mobile (`390×844` @2x)

| Aba Mobile | `scrollWidth` / `innerWidth` | Overflow Horizontal | Bottom Nav 5 Itens Fixa | Observações |
|---|---|---|---|---|
| `01 Visão Geral` | `390 / 390` | **0 (PASS)** | Sim (`Geral`, `Munic.`, `Lanç.`, `Comp.`, `Fontes`) | KPIs legíveis sem quebra no meio de dígitos; Mapa + Inset Card AL empilhados limpamente |
| `02 Município` | `390 / 390` | **0 (PASS)** | Sim | Todos os gráficos e cards empilhados em 1 coluna sem vazamento |
| `03 Lançamentos` | `390 / 390` | **0 (PASS)** | Sim | 50 cards `.tx-mobile-card` tocáveis alinhados à esquerda; `.filter-summary-bar` com quebra limpa dentro de 390px; clique no card abre Drawer de Detalhe fullscreen (`390px`, botão `← Voltar`, `overflowX: false`) |
| `04 Comparativo` | `390 / 390` | **0 (PASS)** | Sim | Tabela comparativa encapsulada em `.table-wrap` com scroll horizontal interno seguro |
| `05 Fontes & PDF` | `390 / 390` | **0 (PASS)** | Sim | Matriz de cobertura encapsulada em `.coverage-matrix-wrap` com scroll interno seguro |

---

## 4. Auditoria Visual vs FigCraft V7.1.6 & Correções Cirúrgicas Aplicadas

Durante a inspeção visual dos screenshots contra `V7.1.6-Alagoas-Portfolio.png`, `V7.1.6-Mobile-Alagoas-Portfolio.png` e `Relatorios-de-PDFs-V3.png`, foram identificados **9 desvios reais** de layout/polimento/acessibilidade em `frontend/`, **todos corrigidos cirurgicamente e re-validados**:

1. **Lupa de busca deslocada em `03 Lançamentos` (Desktop e Mobile):** `.search-input-wrap` possuía `flex: 1 1 260px` dentro de `.field-group` (`flex-direction: column`), criando um vão vertical de 260px e jogando o ícone `🔍` para baixo. Corrigido para `width: 100%; min-width: 0;` em `frontend/css/components.css`.
2. **Overflow interno da `.filter-summary-bar` no Mobile (`390px`):** `white-space: nowrap` fazia a barra azul-marinho atingir `905px` de largura e ser cortada lateralmente. Corrigido para `display: flex; flex-wrap: wrap; white-space: normal; width: 100%;` em `frontend/css/components.css`.
3. **Alinhamento centralizado indevido nos cards mobile `.tx-mobile-card`:** `<button>` herdava `text-align: center` do user-agent. Corrigido com `text-align: left; width: 100%;` em `frontend/css/components.css`.
4. **Quebra de dígitos nos KPIs mobile (`390px`):** valores bilionários quebravam no meio dos dígitos (`R$ 4.204.847.8` / `13,50`). Ajustado `@media (max-width: 768px)` para `.kpi-card__value` com `clamp(13px, 3.85vw, 17px)` e `word-break: normal` em `frontend/css/components.css`.
5. **Botão `✕ Fechar` vazando nos Modais 06 e 07:** `.neo-modal__close` tinha largura fixa `34px`, deixando o texto `"Fechar"` escapar para fora do botão branco. Corrigido para `min-width: 34px; padding: 0 10px; gap: 4px; white-space: nowrap;` em `frontend/css/components.css`.
6. **Coluna 01 do Modal `07 Filtros Avançados` empurrando `Esfera Administrativa` para fora do viewport inicial:** adicionada rolagem interna elegante `max-height: 158px; overflow-y: auto;` em `.adv-chip-group` (`frontend/css/components.css`), deixando `Grupo/Componente`, `Ação` e `Esfera` visíveis imediatamente como no FigCraft.
7. **Colisão visual da etiqueta `Média` + quebra de linha no benchmark municipal (`02 Município`):** badge `Média: R$ 70,3 mi` reposicionado à esquerda em estilo dourado fiel ao FigCraft (`frontend/js/charts.js`), evitando colidir com a barra de Dezembro; `.muni-bench-row` convertido em CSS Grid com `white-space: nowrap` no valor (`frontend/css/components.css`).
8. **Elementos duplicados entre Views e `charts.js`:** removidas duplicações de:
   - Legenda estática `<2mi / >20mi` conflitante no cabeçalho do Mapa (`frontend/js/views/visao-geral.js`);
   - Pílula `Clique no mês → abre card / card` duplicada na legenda dos gráficos mensais (`frontend/js/charts.js`);
   - Callout `CÓD. 0 · Sem bloco informado pelo FNS` duplicado em `frontend/js/views/visao-geral.js`;
   - Pílulas `Maior alta / Maior queda` duplicadas em `frontend/js/views/municipio.js` e `frontend/js/views/comparativo.js`;
   - Legenda e mini-cards de resumo de cobertura duplicados em `frontend/js/views/fontes-pdf.js`.
9. **Acessibilidade (`aria-hidden`) no Modal de Prévia PDF V3:** adicionado `backdrop.setAttribute('aria-hidden', 'false')` na abertura e `'true'` no fechamento em `frontend/js/reports-pdf.js`.

---

## 5. Evidências Visuais Capturadas (Pós-Correções)

Todos os 10 screenshots reais foram salvos em `/Users/brito/Desktop/FNSSystem /Time Frontend/QA e Fidelidade/evidencias/` e comparados visualmente contra o FigCraft V7.1.6:

- `desktop-01-visao-geral.png`
- `desktop-02-municipio.png`
- `desktop-03-lancamentos.png`
- `desktop-04-comparativo.png`
- `desktop-05-fontes-pdf.png`
- `desktop-06-card-mes.png`
- `desktop-07-filtros-avancados.png`
- `desktop-pdf-v3-preview.png`
- `mobile-01-visao-geral.png`
- `mobile-03-lancamentos.png`

---

## 6. Limpeza do Ambiente

- Back-end temporário (`java -jar target/fns-repasses.jar`) na porta `8765`: **encerrado** (porta livre).
- Proxy front-end temporário (`frontend/dev-server.py`) na porta `5173`: **encerrado** (porta livre).
- Integridade preservada: **nenhum arquivo alterado** em `Projeto FNS Repasses/` nem em `Team de Design/`.
