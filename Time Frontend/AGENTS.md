# Manual de Operação — Time Frontend (FNS Repasses)

Este manual define as regras de colaboração, fronteiras de arquivo e restrições de domínio invioláveis para o Gerente Líder e os subagentes do **Time Frontend**.

## Papéis e Fronteiras de Arquivos

Para permitir trabalho em paralelo sem conflitos de edição, cada papel atua estritamente sobre sua área designada:

| Papel | Arquivos sob responsabilidade exclusiva |
| --- | --- |
| **Arquitetura e API (`arquiteto-api`)** | `frontend/js/api.js`, `frontend/js/formatters.js`, `frontend/js/state.js`, `frontend/dev-server.py`, documentação base de `Time Frontend/` |
| **UI e Design System (`ui-design-system`)** | `frontend/css/*`, `frontend/assets/*`, `frontend/js/alagoas-map-data.js` |
| **Telas e Integração (`engenheiro-telas`)** | `frontend/index.html`, `frontend/js/app.js`, módulos de telas/componentes (`frontend/js/views/*`, `frontend/js/components/*`, `frontend/js/reports/*`), `Time Frontend/Telas e Integracao/spec-v716.md` |
| **QA e Fidelidade (`qa-fidelidade`)** | Checklist, relatórios de auditoria e testes em `Time Frontend/QA e Fidelidade/` |

```mermaid
flowchart LR
    G["Gerente Líder Front-End"] --> A["1. Arquitetura e API"]
    G --> U["2. UI e Design System"]
    A --> T["3. Telas e Integração"]
    U --> T
    T --> Q["4. QA e Fidelidade"]
    Q -->|Ajustes| T
    Q -->|Aprovado| G
```

## Regras Invioláveis de Domínio (FNS Repasses)

Todas as telas, gráficos, tabelas, exportações e relatórios DEVEM cumprir 100% do [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md):

1. **Precisão monetária em centavos inteiros:**
   - Todos os valores vindos da API chegam em centavos inteiros (`liquidoCentavos`, `brutoCentavos`, `descontoCentavos`).
   - **Nunca** somar valores em ponto flutuante (`float`) no front-end para exibir totais — utilizar totais da API ou somas de inteiros em centavos.
   - Dividir por `100` **exclusivamente na camada de formatação** (`formatCurrencyFromCentavos`, `formatCurrencyCompact`) com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
   - `brutoCentavos` e `descontoCentavos` podem vir `null`; exibir sempre `"—"` nesses casos.
2. **Separação estrita entre Fundo Estadual (`AL`) e Maceió (`2704302`):**
   - O Fundo Estadual de Saúde (`AL`) **nunca** é misturado ou somado a Maceió (`2704302`).
   - Na aba `02 · Município` (dashboard municipal individual), o seletor aceita apenas os **102 municípios de Alagoas** (nunca `AL`), tendo Maceió (`2704302`) como padrão inicial.
   - Na `01 · Visão Geral`, o mapa coroplético exibe os 102 municípios e destaca o Fundo Estadual (`AL`) em card separado (Inset Card).
3. **Competência ausente vs. competência consultada com zero pagamentos:**
   - Em `/api/cobertura/recorte`, distinguir visualmente:
     - **Coberto com pagamentos** (`cobertos` com `quantidade > 0`)
     - **Consultado com zero pagamentos** (`cobertos` com `quantidade === 0`)
     - **Ausente / não importado** (`faltantes`)
   - Exibir alerta de meses ausentes **somente** quando `faltantes.length > 0` no período selecionado.
4. **Blocos históricos e categoria sem bloco:**
   - Preservar integralmente o rótulo `"Sem bloco informado pelo FNS"` — nunca omitir, renomear nem reclassificar.
   - Popular opções de filtros dinamicamente a partir de `GET /api/opcoes` contextualizado ao recorte.
5. **Isolamento entre fontes (nunca somar entre si):**
   - `FNS Mensal` (`/api/repasses`, `/api/totais`, `/api/resumo`, `/api/resumo/municipios`, `/api/comparacao`) é a série principal da aplicação.
   - `FNS Anual` (`/api/repasses-anuais`) e `CGU Mensal` (`/api/transferencias-cgu`) ficam prontas no cliente `api.js` em métodos isolados e **nunca** são somadas à série principal.
   - Só exibir aviso de cobertura parcial da CGU (`cguMensal.aviso`) caso o usuário abra explicitamente uma consulta dedicada à CGU.
6. **Serialização limpa na API (Zero HTTP 400):**
   - Nunca enviar parâmetros vazios (`""`, `null`, `undefined`) ou parâmetros desconhecidos pelo endpoint.
   - Enviar parâmetros repetíveis como múltiplas entradas na query string (`tipoConsulta=2&tipoConsulta=3`).

## Regras de Linguagem e Interface Limpa (`V7.1.6`)

- **Linguagem humana voltada ao usuário final:**
  - Preferir `"Julho de 2025 · Fundo a Fundo"` em vez de `"2025-07 FAF"`.
  - Preferir `"Base local · Funciona sem internet"` em vez de `"SQLite :8765 offline"`.
- **Sem jargões técnicos nem avisos internos de desenvolvimento:**
  - Não exibir caixas explicando regras internas de back-end, isolamento de tabelas ou notas sobre CGU/FNS Anual nas telas principais nem nos relatórios PDF.
  - Exibir apenas filtros aplicados, totais, `Fonte: FNS — Consulta Detalhada`, data de atualização/geração e alertas reais de lacunas quando existirem.
- **Segurança e robustez:**
  - Escapar qualquer string vinda da API antes de interpolar em HTML (`escapeHtml`).
  - Cancelar requisições obsoletas ao trocar filtros rapidamente (`AbortController` em `api.js`).
  - Respeitar contraste WCAG AA, algarismos tabulares (`font-variant-numeric: tabular-nums`) e `prefers-reduced-motion`.
- **Créditos autorais limpos:**
  - Rodapé com `Projeto desenvolvido por Yuri Henrique` e botões limpos `Portfólio ↗`, `GitHub ↗`, `LinkedIn ↗` (sem `@`, com elevação `-3px` no hover).

## Padrão Técnico de Código

- JavaScript ES Modules puro (`import` / `export`), sem bundler ou dependência de `npm install`.
- Nomes de arquivos em `kebab-case`, funções e variáveis em `camelCase`, constantes globais em `UPPER_SNAKE_CASE`.
- Relatórios PDF estruturados em módulo independente seguindo os 5 modelos oficiais de **`Relatórios de PDFs · V3`** (`PDF 01 · Resumido`, `PDF 02 · Detalhado`, `PDF 03 · Comparativo A × B`, `PDF 04 · Relatório do Município` e `PDF 05 · Ficha do Pagamento / OB`).
