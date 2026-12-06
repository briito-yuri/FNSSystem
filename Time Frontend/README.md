# Time Frontend — FNS Repasses (Alagoas)

> **Status: Fase 1 em andamento — Estrutura do Time, Camada de Dados/API e Design System Neo-Pop (`V7.1.6`)**
> Front-end oficial 100% fiel ao [Contrato da API](../CONTRATO-API-FRONTEND.md) (`e1c3c1b` / `2541802`) e à identidade visual aprovada pelo [Team de Design](../Team%20de%20Design/README.md) (`V7.1.6` Unificado Desktop + Mobile + `V7.1.3 · Animações`), construído em **HTML, CSS e JavaScript (ES Modules) puros**, sem frameworks pesados nem etapa de build obrigatória.

O **Time Frontend** é responsável por transformar as telas aprovadas pelo estúdio de design e os endpoints do back-end Java + SQLite na aplicação web local do **FNS Repasses**, cobrindo os 102 municípios de Alagoas e o Fundo Estadual de Saúde (`AL`) em leitura 100% offline.

## Estrutura do Time

| Papel | Subagente | Pasta | Responsabilidade |
| --- | --- | --- | --- |
| **Gerência / Orquestração** | Gerente Líder de Front-End | [AGENTS.md](AGENTS.md) | Coordenar frentes paralelas, manter integridade do contrato e consolidar entregas |
| **Arquitetura e API** | `arquiteto-api` | [Arquitetura e API](Arquitetura%20e%20API/README.md) | Cliente HTTP completo (`api.js`), formatadores de domínio (`formatters.js`), estado reativo (`state.js`) e servidor local com proxy (`dev-server.py`) |
| **UI e Design System** | `ui-design-system` | [UI e Design System](UI%20e%20Design%20System/README.md) | Tokens Neo-Pop `V7.1.6`, folhas de estilo, animações `V7.1.3`, assets oficiais (`YH`, bandeira AL), geometria do mapa (`alagoas-map-data.js`) e `@media print` A4 |
| **Telas e Integração** | `engenheiro-telas` | [Telas e Integracao](Telas%20e%20Integracao/README.md) | Implementação das 5 abas fichário (`01`–`05`), 2 modais (`06`–`07`), detalhe de lançamento, adaptação Mobile (`M01`–`M08`) e módulo base de relatórios PDF |
| **QA e Fidelidade** | `qa-fidelidade` | [QA e Fidelidade](QA%20e%20Fidelidade/README.md) | Auditoria visual contra `V7.1.6`, testes integrados na API real, verificação das regras de domínio, responsividade e acessibilidade WCAG AA |

## Arquitetura Técnica (Zero Build)

A aplicação vive em [`frontend/`](../frontend/) e utiliza apenas padrões nativos do navegador:

- **HTML semântico:** ponto de entrada único (`frontend/index.html`) com 5 abas fichário no desktop e barra inferior de 5 itens no mobile.
- **CSS modular:** tokens e utilitários Neo-Pop (`V7.1.6`), animações 60fps (`V7.1.3`) com suporte a `prefers-reduced-motion`, e folhas `@media print` A4.
- **JavaScript ES Modules (`type="module"`):**
  - `frontend/js/api.js` — cliente HTTP 100% aderente ao `CONTRATO-API-FRONTEND.md`, com parâmetros repetíveis, cancelamento via `AbortController` e detecção automática de proxy.
  - `frontend/js/formatters.js` — formatação BRL a partir de centavos inteiros, períodos por extenso, datas, CPF/CNPJ e proteção contra XSS.
  - `frontend/js/state.js` — estado global reativo (pub/sub leve) com filtros comuns, 11 filtros avançados, drill-down e sincronização de hash.
  - `frontend/dev-server.py` — servidor Python 3 (stdlib puro) que serve `frontend/` e encaminha `/api/*` via proxy reverso para o back-end local.

## Como Subir Back-End + Front-End Local

Abra dois terminais a partir da raiz do projeto (atenção ao espaço no final do nome da pasta `FNSSystem `):

### Terminal 1 — Back-End Local (Java + SQLite na porta `8765`)

```bash
cd '/Users/brito/Desktop/FNSSystem '
./iniciar-backend.command
```

> O script sobe a API em `http://127.0.0.1:8765`, com atualização automática desligada em modo desenvolvimento e origens locais já liberadas para CORS.

### Terminal 2 — Front-End Local com Proxy `/api/*` (porta `5173`)

```bash
cd '/Users/brito/Desktop/FNSSystem '
python3 frontend/dev-server.py
```

Acesse a aplicação em: **`http://127.0.0.1:5173`**

Opções opcionais do `dev-server.py`:
- `--porta 5173` — altera a porta local do front-end
- `--api-url http://127.0.0.1:8765` — altera o endereço do back-end alvo do proxy
- Override no navegador sem proxy: `?api=http://127.0.0.1:8765` ou `window.FNS_API_BASE`

## Referências Oficiais (Base de Verdade)

- **Back-End e Contrato:** [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md) · [Status do projeto](../status.md) · [Time Backend](../Time%20Backend/README.md)
- **Design Aprovado (4 folhas oficiais):** [Team de Design](../Team%20de%20Design/README.md) · [Passagem de Design](../Team%20de%20Design/Passagem%20do%20Projeto.md)
  - `V7.1.6 · Alagoas × Portfólio` — 7 telas Desktop unificadas (`01`–`07`, Interface Limpa)
  - `V7.1.6 · Mobile (Alagoas × Portfólio)` — 8 telas Mobile unificadas (`M01`–`M08`, bottom nav 5 itens)
  - `V7.1.3 · Animações` — Brilho na Logo `YH`, Bandeira de Alagoas em tecido e micro-interações Neo-Pop
  - `Relatórios de PDFs · V3` — 5 modelos A4 oficiais limpos (`PDF 01 · Resumido`, `PDF 02 · Detalhado`, `PDF 03 · Comparativo A × B`, `PDF 04 · Relatório do Município` e `PDF 05 · Ficha do Pagamento / OB`)

> [!NOTE]
> **Sobre os Relatórios PDF (`Relatórios de PDFs · V3`):** todos os 5 modelos A4 oficiais são construídos de forma **modular** para impressão/PDF direto pelo navegador, permitindo evolução futura sem refatorar as telas principais.

## Continuidade

Para retomar o trabalho em qualquer sessão, consulte a [Passagem do Projeto](Passagem%20do%20Projeto.md) e o [Manual de Operação](AGENTS.md).
