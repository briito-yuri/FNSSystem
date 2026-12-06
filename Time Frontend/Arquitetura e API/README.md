# Arquitetura e API

Subagente responsável: `arquiteto-api`

## Missão

Projetar e manter a fundação técnica do front-end do **FNS Repasses**, garantindo integração 100% aderente ao [CONTRATO-API-FRONTEND.md](../../CONTRATO-API-FRONTEND.md), formatação monetária e temporal consistente, estado reativo previsível e ambiente local de desenvolvimento sem dependência de build.

## Arquivos Entregues (Fase 1)

| Arquivo | Papel |
| --- | --- |
| [`frontend/js/api.js`](../../frontend/js/api.js) | Cliente HTTP completo para todos os endpoints da API FNS Repasses, serializador de parâmetros repetíveis sem strings vazias, allowlists por rota, cancelamento via `AbortController` e classe `ApiError` |
| [`frontend/js/formatters.js`](../../frontend/js/formatters.js) | Formatadores de moeda BRL a partir de centavos inteiros, abreviação compacta para gráficos, inteiros, percentuais, competências/períodos por extenso, modalidades, datas BR, CPF/CNPJ/UG e escape HTML |
| [`frontend/js/state.js`](../../frontend/js/state.js) | Store reativa pub/sub leve com abas, filtros globais + 11 filtros avançados, dashboard municipal (`municipioDashboard`), paginação de lançamentos, comparativo A×B, modais, drill-down e sincronização de hash |
| [`frontend/dev-server.py`](../../frontend/dev-server.py) | Servidor HTTP local em Python 3 (stdlib puro) em `127.0.0.1:5173` com MIME types corretos e proxy reverso `/api/*` → `http://127.0.0.1:8765` (GET, POST, OPTIONS e streaming de CSV) |

## Contratos Técnicos Garantidos

- **Resolução automática de base URL:** usa proxy same-origin (`""` → `/api/...`) quando servido via HTTP/HTTPS, permite override por `?api=` ou `window.FNS_API_BASE`, e adota `http://127.0.0.1:8765` como fallback fora de servidor HTTP.
- **Zero HTTP 400 por serialização:** filtra strings vazias/`null`/`undefined`, respeita parâmetros repetíveis (`tipoConsulta`, `bloco`, `tipoRepasse`, `componente`/`grupo`, `acao`, `documento`/`cpfCnpj`, `esfera`, `processo`, `proposta`, `portaria`, `ordemBancaria`) e limita cada endpoint aos parâmetros aceitos pelo back-end.
- **Rotas isoladas:** `getRepassesAnuais` e `getTransferenciasCgu` permanecem prontos em `api.js` sem nunca misturar dados com o fluxo principal FNS Mensal.
- **Integridade do domínio no estado:** `municipioDashboard` bloqueia `'AL'` (Fundo Estadual) para preservar a regra de que a aba `02 Município` analisa exclusivamente um dos 102 municípios de Alagoas.
