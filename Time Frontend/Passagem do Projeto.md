# Passagem do Projeto — Time Frontend (FNS Repasses)

Documento de continuidade para retomar o desenvolvimento do **Time Frontend** em qualquer nova sessão sem perder contexto, decisões técnicas ou estado de cada frente.

## Estado Atual (6 de dezembro de 2026)

### Entradas Consolidadas
- **Back-End concluído e validado:** commit `e1c3c1b` / `2541802`, 27/27 testes passando, SQLite v5 com 452.922 lançamentos (`jan/2004`–`dez/2026`), contrato documentado em [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md).
- **Design finalizado e aprovado:** 4 folhas oficiais em [FNS Repasses.figcraft](../Team%20de%20Design/Figcraft/FNS%20Repasses.figcraft) — `V7.1.7` Desktop (7 telas `01`–`07` + botão `★ Relatório Completo`), `V7.1.7` Mobile (8 telas `M01`–`M08` + `★ Completo`), `V7.1.7 · Animações & Controles` (4 pranchas `A01`–`A04`: Logo YH, Bandeira AL, Micro-interações e **Selects Customizados, Seletor de Período & Barras de Rolagem Neo-Pop**) e **`Relatórios de PDFs · V4`** (6 modelos A4 limpos: `PDF 01 · Resumido`, `PDF 02 · Detalhado`, `PDF 03 · Comparativo A × B`, `PDF 04 · Relatório do Município`, `PDF 05 · Ficha do Pagamento / OB` e **`PDF 06 · Relatório Completo / Dossiê A4`**).

### Status das Frentes (Entrega V7.1.7 + PDFs V4 Concluída e Validada)

| Frente | Responsável | Status | Entregas |
| --- | --- | --- | --- |
| **Estrutura do Time + Camada de Dados/API + Gráficos & 6 PDFs V4** | `arquiteto-frontend` | **Concluída** | Documentação de `Time Frontend/`, `frontend/js/api.js`, `formatters.js`, `state.js`, `charts.js`, `reports-pdf.js` (**6 modelos A4 V4** com download direto `.pdf` em 1 clique) e `frontend/dev-server.py` (com proxy `/api/*` + gerador offline `POST /local/gerar-pdf`) |
| **UI, Design System, Animações & Controles `A04` (`V7.1.7`)** | `engenheiro-design-system` | **Concluída** | `frontend/css/{tokens,base,layout,components,animations,print}.css`, `frontend/js/neo-controls.js` (selects customizados com busca, seletor de período `4×3`, scrollbars Neo-Pop e `::selection`), `frontend/assets/logo/*` e `catalogo-classes.md` |
| **Mapa IBGE 102 Municípios & Telas (`V7.1.7`)** | `engenheiro-telas` | **Concluída** | `frontend/js/alagoas-map-data.js` (**malha oficial IBGE com todos os 102 municípios reais de Alagoas**, 100% offline, `AL ≠ Maceió`), `frontend/index.html`, `app.js` e 6 views com botões `★ Relatório Completo` e download direto de PDF |
| **QA, PDFs Reais & Fidelidade Visual** | `qa-frontend` | **Aprovada 100%** | 14/14 rotas HTTP 200, **6/6 arquivos `.pdf` reais gerados e validados** (`%PDF-1.4`, 1 pág. A4 exata nos modelos `01`/`03`/`04`/`05`, multi-página com `thead` repetido em `02`/`06`), 0 erros de console/rede, Mobile `390×844` sem overflow (`390 === 390`) e evidências em [QA e Fidelidade](QA%20e%20Fidelidade/evidencias) |

## Decisões Arquiteturais Registradas

1. **Zero build obrigatório:** HTML, CSS e JS ES Modules puros em `frontend/`, abrindo em qualquer navegador moderno via `python3 frontend/dev-server.py` (`http://127.0.0.1:5173`).
2. **Proxy transparente sem atrito de CORS:** `frontend/dev-server.py` encaminha `/api/*` para `http://127.0.0.1:8765` preservando query strings repetíveis, `POST /api/atualizacoes` e streaming de CSV (`Content-Disposition`), enquanto `api.js` também aceita override via `?api=` ou `window.FNS_API_BASE` (com fallback `http://127.0.0.1:8765`).
3. **Contrato estrito em `api.js`:** allowlists de parâmetros por endpoint garantem que campos extras do estado global jamais provoquem HTTP `400`; `POST /api/atualizacoes` envia `de`, `ate` e `tipoConsulta` na query string exatamente como esperado por `ServidorLocal.java`.
4. **Centavos inteiros de ponta a ponta:** `formatters.js` divide por `100` somente na apresentação BRL; valores nulos retornam `"—"`; toda interpolação usa `escapeHtml`.
5. **Estado reativo centralizado (`state.js`):** pub/sub leve com seletores, contagem de filtros avançados ativos (`contarFiltrosAvancadosAtivos`), drill-down padronizado (`drillDownParaLancamentos`), proteção para nunca atribuir `'AL'` ao dashboard individual `municipioDashboard` (padrão `'2704302'` Maceió) e sincronização com `window.location.hash`.
6. **Relatórios PDF V3 modulares (5 modelos A4):** implementação modular dos 5 modelos oficiais de **`Relatórios de PDFs · V3`** (`resumido`, `detalhado`, `comparativo`, `municipio`, `ficha-ob`), controlados por `state.modais.relatorioPdfModal`.
7. **Separação Git e Back-End intocado:** todo o front-end foi organizado e commitado na branch `feat/frontend-fns` (`frontend/` e `Time Frontend/`), sem alterar `Team de Design/` nem o JAR Java do back-end (`Projeto FNS Repasses/`).

## Como Rodar Localmente

```bash
# Terminal 1 — Back-end local (porta 8765)
cd "/Users/brito/Desktop/FNSSystem /Projeto FNS Repasses"
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — Front-end + proxy transparente para /api/* (porta 5173)
python3 "/Users/brito/Desktop/FNSSystem /frontend/dev-server.py" --porta 5173 --api-url http://127.0.0.1:8765
```

Depois abra `http://127.0.0.1:5173/` no navegador.

## Próximos Passos Opcionais

1. Publicar a branch `feat/frontend-fns` no GitHub (`git push -u origin feat/frontend-fns`) quando desejar abrir PR/merge.
2. Caso futuramente queira servir o front-end direto pelo JAR Java sem precisar do `dev-server.py`, basta adicionar rota estática no `ServidorLocal.java` (mantido intocado nesta entrega por decisão do projeto).
