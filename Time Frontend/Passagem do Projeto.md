# Passagem do Projeto — Time Frontend (FNS Repasses)

Documento de continuidade para retomar o desenvolvimento do **Time Frontend** em qualquer nova sessão sem perder contexto, decisões técnicas ou estado de cada frente.

## Estado Atual (6 de dezembro de 2026)

### Entradas Consolidadas
- **Back-End concluído e validado:** commit `e1c3c1b` / `2541802`, 27/27 testes passando, SQLite v5 com 452.922 lançamentos (`jan/2004`–`dez/2026`), contrato documentado em [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md).
- **Design finalizado e aprovado:** 4 folhas oficiais em [FNS Repasses.figcraft](../Team%20de%20Design/Figcraft/FNS%20Repasses.figcraft) — `V7.1.6` Desktop (7 telas `01`–`07`), `V7.1.6` Mobile (8 telas `M01`–`M08`), `V7.1.3 · Animações` (3 pranchas) e **`Relatórios de PDFs · V3`** (5 modelos A4 limpos: `PDF 01 · Resumido`, `PDF 02 · Detalhado`, `PDF 03 · Comparativo A × B`, `PDF 04 · Relatório do Município` e `PDF 05 · Ficha do Pagamento / OB`).

### Status das Frentes (Fase 1)

| Frente | Responsável | Status | Entregas |
| --- | --- | --- | --- |
| **Estrutura do Time + Camada de Dados/API** | `arquiteto-api` | **Concluída (Fase 1)** | Documentação de `Time Frontend/`, `frontend/js/api.js`, `frontend/js/formatters.js`, `frontend/js/state.js` e `frontend/dev-server.py` |
| **UI, Design System & Mapa AL** | `ui-design-system` | Em andamento (paralelo) | `frontend/css/*`, `frontend/assets/*`, `frontend/js/alagoas-map-data.js` |
| **Especificação & Telas (`V7.1.6`)** | `engenheiro-telas` | Aguardando início / paralelo | `Time Frontend/Telas e Integracao/spec-v716.md`, `frontend/index.html`, views das 5 abas + modais + relatórios modulares |
| **QA & Fidelidade** | `qa-fidelidade` | Próxima fase | Auditoria visual Desktop/Mobile, testes contra API `8765`, validação de domínio e acessibilidade |

## Decisões Arquiteturais Registradas

1. **Zero build obrigatório:** HTML, CSS e JS ES Modules puros em `frontend/`, abrindo em qualquer navegador moderno via `python3 frontend/dev-server.py` (`http://127.0.0.1:5173`).
2. **Proxy transparente sem atrito de CORS:** `frontend/dev-server.py` encaminha `/api/*` para `http://127.0.0.1:8765` preservando query strings repetíveis, `POST /api/atualizacoes` e streaming de CSV (`Content-Disposition`), enquanto `api.js` também aceita override via `?api=` ou `window.FNS_API_BASE` (com fallback `http://127.0.0.1:8765`).
3. **Contrato estrito em `api.js`:** allowlists de parâmetros por endpoint garantem que campos extras do estado global jamais provoquem HTTP `400`; `POST /api/atualizacoes` envia `de`, `ate` e `tipoConsulta` na query string exatamente como esperado por `ServidorLocal.java`.
4. **Centavos inteiros de ponta a ponta:** `formatters.js` divide por `100` somente na apresentação BRL; valores nulos retornam `"—"`; toda interpolação usa `escapeHtml`.
5. **Estado reativo centralizado (`state.js`):** pub/sub leve com seletores, contagem de filtros avançados ativos (`contarFiltrosAvancadosAtivos`), drill-down padronizado (`drillDownParaLancamentos`), proteção para nunca atribuir `'AL'` ao dashboard individual `municipioDashboard` (padrão `'2704302'` Maceió) e sincronização com `window.location.hash`.
6. **Relatórios PDF V3 modulares (5 modelos A4):** implementação modular dos 5 modelos oficiais de **`Relatórios de PDFs · V3`** (`resumido`, `detalhado`, `comparativo`, `municipio`, `ficha-ob`), controlados por `state.modais.relatorioPdfModal`.

## Próximos Passos

1. Consolidar entrega de UI/Design System (`frontend/css/`, `frontend/assets/`, `alagoas-map-data.js`).
2. Implementar as 5 abas fichário (`01 Visão Geral`, `02 Município`, `03 Lançamentos`, `04 Comparativo`, `05 Fontes & PDF`), modais (`06 Card do Mês`, `07 Filtros Avançados FNS`, detalhe do lançamento) e adaptação Mobile (`M01`–`M08`) consumindo `api.js`, `formatters.js` e `state.js`.
3. Executar rodada completa de QA e Fidelidade contra o back-end local rodando em `127.0.0.1:8765`.
