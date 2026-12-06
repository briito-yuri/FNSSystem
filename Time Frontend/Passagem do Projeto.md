# Passagem do Projeto — Time Frontend (FNS Repasses)

Documento de continuidade para retomar o desenvolvimento do **Time Frontend** em qualquer nova sessão sem perder contexto, decisões técnicas ou estado de cada frente.

## Estado Atual (6 de dezembro de 2026)

### Entradas Consolidadas
- **Back-End concluído e validado:** commit `e1c3c1b` / `2541802`, 27/27 testes passando, SQLite v5 com 452.922 lançamentos (`jan/2004`–`dez/2026`), contrato documentado em [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md).
- **Design finalizado e aprovado:** 4 folhas oficiais em [FNS Repasses.figcraft](../Team%20de%20Design/Figcraft/FNS%20Repasses.figcraft) — `V7.1.6` Desktop (7 telas `01`–`07`), `V7.1.6` Mobile (8 telas `M01`–`M08`), `V7.1.3 · Animações` (3 pranchas) e **`Relatórios de PDFs · V3`** (5 modelos A4 limpos: `PDF 01 · Resumido`, `PDF 02 · Detalhado`, `PDF 03 · Comparativo A × B`, `PDF 04 · Relatório do Município` e `PDF 05 · Ficha do Pagamento / OB`).

### Status das Frentes (Entrega Concluída e Validada)

| Frente | Responsável | Status | Entregas |
| --- | --- | --- | --- |
| **Estrutura do Time + Camada de Dados/API + Gráficos & PDFs** | `arquiteto-frontend` | **Concluída** | Documentação de `Time Frontend/`, `frontend/js/api.js`, `formatters.js`, `state.js`, `charts.js`, `reports-pdf.js` (5 modelos A4 V3) e `frontend/dev-server.py` |
| **UI, Design System & Animações (`V7.1.6` + `V7.1.3` + `PDFs V3`)** | `engenheiro-design-system` | **Concluída** | `frontend/css/{tokens,base,layout,components,animations,print}.css`, `frontend/assets/logo/*` e `Time Frontend/UI e Design System/catalogo-classes.md` |
| **Especificação FigCraft, Mapa AL & Telas (`V7.1.6`)** | `engenheiro-telas` | **Concluída** | `Time Frontend/Telas e Integracao/spec-v716.md`, `frontend/js/alagoas-map-data.js` (21 polígonos reais + 102 municípios), `frontend/index.html`, `app.js` e 6 views (`visao-geral`, `municipio`, `lancamentos`, `comparativo`, `fontes-pdf`, `modais`) |
| **QA & Fidelidade Visual** | `qa-frontend` | **Aprovada 100%** | 14/14 rotas HTTP 200 via proxy sobre a base real (452.922 lançamentos), 0 erros de console/rede em 92 chamadas, Mobile `390×844` sem overflow nas 5 abas, correções cirúrgicas aplicadas e 10 evidências visuais em [relatorio-qa.md](QA%20e%20Fidelidade/relatorio-qa.md) |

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
