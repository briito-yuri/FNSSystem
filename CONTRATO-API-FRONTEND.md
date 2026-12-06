# Contrato da API FNS Repasses para o Front-End

Este documento consolida **tudo o que o back-end Java + SQLite entrega pronto** para o time ou agente de front-end desenhar a interface, escolher telas e integrar os dados sem precisar inspecionar o código Java.

- **Estado do back-end:** Concluído e validado (`e1c3c1b`, 27/27 testes aprovados, esquema SQLite v5 com índices de expressão para busca instantânea em 452.922 lançamentos de jan/2004 a dez/2026).
- **Base URL padrão:** `http://127.0.0.1:8765`
- **Banco local padrão:** `Projeto FNS Repasses/dados/fns-repasses.sqlite` (leitura 100% offline; internet usada somente ao disparar atualização).
- **Documentação complementar:** [Status do projeto](status.md) · [README do back-end](Projeto%20FNS%20Repasses/README.md) · [Passagem técnica](Time%20Backend/Passagem%20do%20Projeto.md)

---

## 1. Como subir o back-end para desenvolver o Front-End

### Forma mais rápida — Inicializador pronto (`iniciar-backend.command`)

Na raiz do repositório (note o espaço no final do nome da pasta local `'/Users/brito/Desktop/FNSSystem '`), dê **duplo clique** em [iniciar-backend.command](iniciar-backend.command) no Finder (macOS) ou execute pelo terminal:

```bash
cd '/Users/brito/Desktop/FNSSystem '
./iniciar-backend.command
```

O inicializador verifica o JAR (compilando automaticamente se necessário), confere se a porta está livre e sobe a API instantaneamente com:
- **Porta padrão:** `8765` (`http://127.0.0.1:8765/api/saude`);
- **Atualização automática do FNS:** desligada por padrão (`--intervalo-minutos 0`) para subida instantânea em desenvolvimento;
- **CORS local já liberado** para `localhost` e `127.0.0.1` nas portas `5173`, `3000`, `4173` e `8080`.

Para personalizar por parâmetro ou variável de ambiente:
```bash
# Ativar atualização automática a cada 24h (1440 min):
./iniciar-backend.command --com-atualizacao

# Ou definir intervalo, porta, banco ou origens CORS:
./iniciar-backend.command --porta 8765 --intervalo-minutos 60 --origem-permitida http://localhost:5173
FNS_INTERVALO_MINUTOS=1440 FNS_PORTA=8765 ./iniciar-backend.command
```

### Execução manual via Maven / Java

```bash
cd '/Users/brito/Desktop/FNSSystem /Projeto FNS Repasses'
./mvnw -B -ntp clean verify
```

### Opção A — Front-end separado com CORS local liberado (Vite, Next.js, etc.)

Informe `--origem-permitida` com uma ou mais origens de loopback separadas por vírgula. `--intervalo-minutos 0` evita consultas automáticas ao FNS durante o desenvolvimento.

```bash
java -jar target/fns-repasses.jar servir \
  --porta 8765 \
  --intervalo-minutos 0 \
  --origem-permitida http://localhost:5173,http://127.0.0.1:5173
```

- Somente origens `http://localhost[:porta]` ou `http://127.0.0.1[:porta]` são aceitas em `--origem-permitida`.
- O servidor responde `OPTIONS` (preflight) com `204 No Content` e devolve `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods: GET, POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`, `Access-Control-Expose-Headers: Content-Disposition, Location` e `Vary: Origin`.
- Sem `--origem-permitida`, a API aceita apenas chamadas da própria origem (`403` para origens externas).

### Opção B — Proxy do dev server (sem precisar de CORS)

Suba o JAR normalmente (`java -jar target/fns-repasses.jar servir --intervalo-minutos 0`) e configure o proxy do Vite/Next para encaminhar `/api/*` para `http://127.0.0.1:8765`.

> [!NOTE]
> O back-end ainda mantém uma página estática mínima de smoke test em `GET /`, mas o front-end oficial pode ser construído de forma totalmente independente consumindo apenas `/api/*`.

---

## 2. Mapa de recursos prontos para o Front-End decidir o que exibir

| Capacidade de produto | Endpoint(s) | O que alimenta na interface |
| --- | --- | --- |
| Saúde e disponibilidade | `GET /api/saude` | Indicador de conexão com o serviço local |
| Inventário de fontes e cobertura global | `GET /api/fontes`, `GET /api/cobertura` | Painel de transparência, badges de período coberto, data da última sincronização e aviso de cobertura parcial da CGU |
| Filtros dinâmicos | `GET /api/opcoes` | Seletores de 102 municípios + Fundo Estadual (`AL`), modalidades, blocos, grupos/componentes, ações (código + nome), tipos de repasse e esferas administrativas contextualizados ao recorte |
| KPIs / Cartões de totais | `GET /api/totais` | Quantidade, valor bruto, descontos e valor líquido exatos em centavos para qualquer recorte |
| Evolução temporal e classificação | `GET /api/resumo` | Gráficos de linha/barra por mês, distribuição por modalidade, bloco e tipo de repasse, e drill-down para lançamentos |
| Ranking e mapa de Alagoas | `GET /api/resumo/municipios` | Ranking de municípios + Fundo Estadual e mapa coroplético de Alagoas em uma única requisição |
| Tabela paginada com busca e ordenação | `GET /api/repasses` | Listagem paginada com `id` estável, busca textual (`busca`) e ordenação por coluna (`ordenarPor`, `direcao`) |
| Detalhe de um lançamento | `GET /api/repasses/{id}` | Modal, drawer ou rota dedicada (`/pagamentos/:id`) com todos os metadados do FNS (beneficiário, CPF/CNPJ, OB, banco/agência/conta, ação, processo, etc.) |
| Cobertura e lacunas do recorte | `GET /api/cobertura/recorte` | Avisos no dashboard e nos relatórios distinguindo **mês ausente** de **mês consultado com zero pagamentos** |
| Comparação lado a lado | `GET /api/comparacao` | Comparativo de dois períodos ou dois municípios (totais, cobertura, séries mensais, diferença absoluta e variação percentual) |
| Exportação para planilha | `GET /api/repasses/exportar.csv` | Download direto em CSV UTF-8 com BOM (abre com acentos corretos no Excel) respeitando filtros, busca e ordenação |
| Atualização sob demanda + status | `POST /api/atualizacoes`, `GET /api/atualizacoes` | Botão de sincronização com o FNS + barra de progresso por polling (consultas continuam funcionando em paralelo) |
| Séries complementares (separadas) | `GET /api/repasses-anuais`, `GET /api/transferencias-cgu` | Abas ou seções opcionais de consulta aos agregados anuais do FNS e às transferências mensais da CGU |

---

## 3. Regras de domínio que o Front-End deve respeitar

> [!IMPORTANT]
> As regras abaixo são **diretrizes internas de implementação** para o código do front-end — **não** devem ser copiadas como caixas de aviso técnico na interface principal do usuário. Exiba o aviso de cobertura parcial da CGU **somente** em telas/abas que consultem a rota da CGU, e avisos de meses ausentes **somente** quando `cobertura.faltantes` não estiver vazio.

1. **Valores monetários sempre em centavos inteiros (`long`):**
   - `liquidoCentavos` é sempre inteiro não nulo; `brutoCentavos` e `descontoCentavos` podem ser `null` quando a fonte não informar o campo em algum lançamento do recorte.
   - Divida por `100` somente na formatação (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`). Nunca some floats antes de exibir totais — use os totais vindos de `/api/totais`, `/api/resumo` e `/api/resumo/municipios`.
2. **Fundo Estadual (`AL`) versus Maceió (`2704302`):**
   - O Fundo Estadual de Saúde usa código `AL` (`opcoes.fundoEstadual`). Ele **não** é somado dentro de Maceió (`2704302`). Quando `municipio` é omitido, entram os 102 municípios + Fundo Estadual.
3. **Mês ausente vs. mês consultado com zero pagamentos:**
   - Em `/api/cobertura/recorte`, `faltantes` são competências não importadas (não entram nos totais); `cobertos` com `quantidade: 0` são competências consultadas no FNS que legitimamente não tiveram pagamentos (ex.: `2004-12` e `2022-01` em Outros Pagamentos).
   - A cobertura é calculada por **mês e modalidade**, independentemente de município/bloco/tipo de repasse.
4. **Blocos históricos e `Sem bloco informado pelo FNS`:**
   - Rótulos variam ao longo do histórico (2004–2026). Use `GET /api/opcoes` (inclusive com `de`/`ate`/`tipoConsulta`) para popular opções reais do recorte.
   - Pagamentos cujo código de bloco veio `0`/vazio do FNS chegam como `"Sem bloco informado pelo FNS"`. Nunca omita nem reclassifique essa categoria.
5. **Três fontes independentes (nunca somar entre si):**
   - **FNS Mensal** (`/api/repasses`, `/api/resumo`, `/api/totais`, `/api/resumo/municipios`, `/api/comparacao`): série principal detalhada (`jan/2004`–`dez/2026`).
   - **FNS Anual** (`/api/repasses-anuais`): agregados anuais publicados nos downloads do Portal FNS (`2020` e `2025` na base local).
   - **CGU Mensal** (`/api/transferencias-cgu`): série complementar agregada por favorecido e código SIAFI, com **cobertura parcial** (`jan/2020`–`mar/2022` e `jul/2025`). Sempre exibir `cguMensal.aviso` e os períodos disponíveis retornados por `GET /api/fontes` quando essa fonte for mostrada.
6. **Beneficiários Pessoa Física em Outros Pagamentos:**
   - Por decisão de produto, a API preserva e expõe nome, documento (CPF/CNPJ) e dados bancários publicados pelo FNS em `repasse.detalhes`.

---

## 4. Parâmetros de filtro comuns

Aceitos em `GET /api/repasses`, `GET /api/repasses/exportar.csv`, `GET /api/resumo`, `GET /api/resumo/municipios`, `GET /api/totais`, `GET /api/opcoes` e `GET /api/cobertura/recorte`:

| Parâmetro | Tipo | Repetível? | Descrição e regras |
| --- | --- | --- | --- |
| `de` | `AAAA` ou `AAAA-MM` | Não | Início inclusivo (`2024` equivale a `2024-01`) |
| `ate` | `AAAA` ou `AAAA-MM` | Não | Fim inclusivo (`2024` equivale a `2024-12`; para o ano corrente limita ao mês atual) |
| `ano` | inteiro (`1`–`9999`) | Não | Filtra um ano exato |
| `mes` | inteiro (`1`–`12`) | Não | Filtra um mês exato |
| `municipio` | string | Não | Código IBGE (6 ou 7 dígitos, ex. `2704302`), nome completo (`Maceió`), ou `AL` para o Fundo Estadual |
| `tipoConsulta` | `2` ou `3` | **Sim** | `2` = Fundo a Fundo, `3` = Outros Pagamentos. Omitido = ambas |
| `bloco` | string | **Sim** | Nome do bloco (insensível a acentos/maiúsculas) |
| `tipoRepasse` | string | **Sim** | Tipo de repasse (ex. `MUNICIPAL`, `ESTADUAL`, `OUTROS`) |
| `componente` (ou alias `grupo`) | string | **Sim** | Grupo / Componente do FNS (insensível a acentos/maiúsculas, ex. `ATENÇÃO PRIMÁRIA`, `VIGILÂNCIA EM SAÚDE`) |
| `acao` | string | **Sim** | Ação detalhada pelo **nome** (insensível a acentos/maiúsculas) ou pelo **código numérico** (`codigoAcao`, ex. `62113`) |
| `documento` (ou alias `cpfCnpj`) | string | **Sim** | CPF, CNPJ ou UG da entidade beneficiária (aceita com ou sem pontuação `.` `/` `-`) |
| `entidade` | string | Não | Busca parcial pelo nome/razão social da entidade beneficiária (insensível a acentos/maiúsculas) |
| `esfera` | string | **Sim** | Esfera administrativa (`MUNICIPAL`, `ESTADUAL`, `PRIVADA`, `PARTICULAR`, `FEDERAL`) |
| `processo` | string | **Sim** | Número do processo (aceita formatado `25000.097442/2025-58` ou só dígitos `25000097442202558`) |
| `proposta` | string | **Sim** | Número da proposta/subprojeto (aceita com ou sem pontuação) |
| `portaria` | string | **Sim** | Número exato da portaria (ex. `6824` ou `3214/2009`) |
| `ordemBancaria` | string | **Sim** | Número da ordem bancária (ex. `805483`, `024107` ou `B81049`; insensível a maiúsculas) |
| `dataObDe` | `AAAA-MM-DD` | Não | Data inicial inclusiva da Ordem Bancária (`dataOrdemBancaria`) |
| `dataObAte` | `AAAA-MM-DD` | Não | Data final inclusiva da Ordem Bancária (`dataOrdemBancaria`) |
| `busca` | string | Não | Busca textual livre em qualquer campo (entidade, CPF/CNPJ, OB, ação, processo, município, bloco ou tipo) |

**Regra de combinação:** múltiplos valores do mesmo parâmetro funcionam como **OU** (`tipoConsulta=2&tipoConsulta=3`); parâmetros diferentes funcionam como **E**. Parâmetros vazios ou desconhecidos retornam HTTP `400`.

---

## 5. Catálogo completo de endpoints

### 5.1 Saúde e Inventário de Fontes

#### `GET /api/saude`
Verifica se a API local está ativa.
```json
{ "estado": "ok" }
```

#### `GET /api/fontes`
Inventário completo de todas as fontes disponíveis no SQLite local (FNS mensal, FNS anual e CGU mensal).
```json
{
  "fnsMensal": {
    "competencias": 552,
    "quantidadeRepasses": 452922,
    "modalidades": [
      {
        "tipoConsulta": 2,
        "nome": "Fundo a Fundo",
        "de": "2004-01",
        "ate": "2026-12",
        "competencias": 276,
        "quantidadeRepasses": 389198,
        "ultimaAtualizacao": "2026-12-06T01:57:10.509405Z"
      },
      {
        "tipoConsulta": 3,
        "nome": "Outros Pagamentos",
        "de": "2004-01",
        "ate": "2026-12",
        "competencias": 276,
        "quantidadeRepasses": 63724,
        "ultimaAtualizacao": "2026-12-06T01:10:19.895670Z"
      }
    ]
  },
  "fnsAnual": [
    {
      "fonteId": 1,
      "nomeFonte": "Portal FNS — Repasse Anual Fundo a Fundo",
      "anoReferencia": 2020,
      "nomeArquivo": "repasse-faf-2020.csv",
      "sha256": "...",
      "importadaEm": "...",
      "quantidadeAlagoas": 2206
    }
  ],
  "cguMensal": {
    "aviso": "Cobertura parcial: série complementar separada, não somar com os totais mensais do FNS.",
    "periodos": [
      {
        "fonteId": 1,
        "periodoReferencia": "2020-01",
        "nomeArquivo": "202001_Transferencias.zip",
        "urlFonte": "https://portaldatransparencia.gov.br/download-de-dados/transferencias/202001",
        "sha256": "...",
        "importadaEm": "...",
        "quantidadeAlagoasFns": 672
      }
    ]
  }
}
```

---

### 5.2 Opções e Cobertura

#### `GET /api/opcoes`
Aceita todos os **filtros comuns** para contextualizar `blocos`, `tiposRepasse`, `componentes` (grupos), `acoes` e `esferas` ao recorte. `municipios` (102 do IBGE), `fundoEstadual` e `tiposConsulta` vêm sempre completos.
```json
{
  "fundoEstadual": { "codigo": "AL", "nome": "Fundo Estadual de Saúde de Alagoas" },
  "municipios": [
    { "codigo": "2700102", "nome": "Água Branca" }
  ],
  "tiposConsulta": [
    { "id": 2, "nome": "Fundo a Fundo" },
    { "id": 3, "nome": "Outros Pagamentos" }
  ],
  "blocos": [
    "ATENÇÃO BÁSICA",
    "Manutenção das Ações e Serviços Públicos de Saúde",
    "Sem bloco informado pelo FNS"
  ],
  "tiposRepasse": ["ESTADUAL", "MUNICIPAL", "OUTROS"],
  "componentes": [
    "ASSISTÊNCIA FARMACÊUTICA",
    "ATENÇÃO PRIMÁRIA",
    "VIGILÂNCIA EM SAÚDE"
  ],
  "acoes": [
    { "codigo": "62113", "nome": "INCENTIVO FINANCEIRO AOS ESTADOS, DISTRITO FEDERAL E MUNICÍPIOS EXECUÇÃO AÇÕES VIGILÂNCIA SANITÁRIA" }
  ],
  "esferas": ["ESTADUAL", "FEDERAL", "MUNICIPAL", "PARTICULAR", "PRIVADA"]
}
```

#### `GET /api/cobertura`
Lista todas as competências gravadas no SQLite (`Cobertura[]`), ordenadas por `ano`, `mes`, `tipoConsulta`.

#### `GET /api/cobertura/recorte`
Aceita os **filtros comuns** e informa o período efetivo (`de`, `ate`), quais competências estão `faltantes` e quais estão `cobertos` (incluindo meses com `quantidade: 0`).
```json
{
  "de": "2003-12",
  "ate": "2004-01",
  "faltantes": [
    { "ano": 2003, "mes": 12, "tipoConsulta": 2 },
    { "ano": 2003, "mes": 12, "tipoConsulta": 3 }
  ],
  "cobertos": [
    {
      "ano": 2004,
      "mes": 1,
      "tipoConsulta": 2,
      "fonte": "FNS — Consulta Detalhada",
      "quantidade": 978,
      "atualizadaEm": "2026-12-06T01:57:10.509405Z"
    }
  ]
}
```

---

### 5.3 Indicadores, Séries e Ranking Municipal

#### `GET /api/totais`
Aceita os **filtros comuns**. Retorna os indicadores consolidados do recorte.
```json
{
  "quantidade": 978,
  "brutoCentavos": 2746296822,
  "descontoCentavos": 97791703,
  "liquidoCentavos": 2648505119
}
```

#### `GET /api/resumo`
Aceita os **filtros comuns**. Agrupa por `(ano, mes, tipoConsulta, bloco, tipoRepasse)` ordenado do mês mais recente para o mais antigo.
```json
[
  {
    "ano": 2025,
    "mes": 7,
    "tipoConsulta": 2,
    "bloco": "Manutenção das Ações e Serviços Públicos de Saúde",
    "tipoRepasse": "MUNICIPAL",
    "quantidade": 2300,
    "brutoCentavos": 37400000000,
    "descontoCentavos": 320000000,
    "liquidoCentavos": 37080000000
  }
]
```

#### `GET /api/resumo/municipios`
Aceita os **filtros comuns**. Agrupa por município (e Fundo Estadual `AL`), ordenado por `liquidoCentavos DESC, municipio ASC`.
```json
[
  {
    "codigoMunicipio": "2704302",
    "municipio": "Maceió",
    "quantidade": 36,
    "brutoCentavos": 7828838038,
    "descontoCentavos": 239672940,
    "liquidoCentavos": 7589165098
  },
  {
    "codigoMunicipio": "AL",
    "municipio": "Fundo Estadual de Saúde de Alagoas",
    "quantidade": 20,
    "brutoCentavos": 4571046523,
    "descontoCentavos": 3791400,
    "liquidoCentavos": 4567255123
  }
]
```

---

### 5.4 Lançamentos, Detalhe por ID e Exportação CSV

#### `GET /api/repasses`
Aceita os **filtros comuns** + parâmetros de paginação e ordenação:

| Parâmetro extra | Padrão | Valores aceitos |
| --- | --- | --- |
| `limite` | `100` | `1` a `500` |
| `deslocamento` | `0` | inteiro `>= 0` |
| `ordenarPor` | `periodo` | `periodo`, `liquido`, `bruto`, `municipio`, `bloco`, `modalidade` |
| `direcao` | `desc` (para `periodo`/`liquido`/`bruto`) ou `asc` (para `municipio`/`bloco`/`modalidade`) | `asc`, `desc` |

```json
{
  "itens": [
    {
      "id": 145820,
      "ano": 2022,
      "mes": 3,
      "tipoConsulta": 2,
      "repasse": {
        "codigoMunicipio": "2701308",
        "municipio": "Cajueiro",
        "bloco": "Sem bloco informado pelo FNS",
        "tipoRepasse": "MUNICIPAL",
        "brutoCentavos": 300000000,
        "descontoCentavos": 0,
        "liquidoCentavos": 300000000,
        "detalhes": {
          "entidade": "FUNDO MUNICIPAL DE SAUDE DE CAJUEIRO",
          "cnpjOuCpfEntidade": "...",
          "esferaAdministrativa": "MUNICIPAL",
          "numeroOrdemBancaria": "805483",
          "dataOrdemBancaria": "2022-03-09",
          "codigoBloco": "0"
        }
      }
    }
  ],
  "total": 1,
  "limite": 100,
  "deslocamento": 0
}
```

#### `GET /api/repasses/{id}`
Retorna um único `LinhaRepasse` pelo `id` inteiro positivo (`200`), ou `404` se não existir (`400` se `id` não for numérico positivo).

#### `GET /api/repasses/exportar.csv`
Aceita os **filtros comuns** + `ordenarPor` + `direcao`.
- Retorna `text/csv; charset=utf-8` com BOM UTF-8 (`\uFEFF`), cabeçalho `Content-Disposition: attachment; filename="fns-repasses.csv"` e proteção contra injeção de fórmula em planilha.
- Colunas: `id,ano,mes,tipo_consulta,modalidade,codigo_municipio,municipio,bloco,tipo_repasse,entidade,documento_entidade,esfera_administrativa,numero_ordem_bancaria,data_ordem_bancaria,acao,componente,competencia_parcela,processo,valor_bruto_reais,valor_desconto_reais,valor_liquido_reais,bruto_centavos,desconto_centavos,liquido_centavos`.

---

### 5.5 Comparação entre Períodos ou Municípios

#### `GET /api/comparacao`
Compara dois recortes (`ladoA` e `ladoB`) em uma única chamada.

- **Filtros compartilhados (aplicados aos dois lados, salvo se sobrescritos):** `tipoConsulta`, `bloco`, `tipoRepasse`, `busca`, `ano`, `mes`, `de`, `ate`, `municipio`.
- **Filtros específicos do lado A:** `anoA`, `mesA`, `deA`, `ateA`, `municipioA`.
- **Filtros específicos do lado B:** `anoB`, `mesB`, `deB`, `ateB`, `municipioB`.
- Pelo menos um filtro específico de lado (`*A` ou `*B`) deve ser informado (senão retorna `400`).

Exemplos:
- Dois períodos em Maceió: `/api/comparacao?municipio=2704302&deA=2024-01&ateA=2024-12&deB=2025-01&ateB=2025-12&tipoConsulta=2`
- Dois municípios em jul/2025: `/api/comparacao?de=2025-07&ate=2025-07&tipoConsulta=2&municipioA=2704302&municipioB=AL`

Resposta (`diferenca` = `ladoB - ladoA`; `variacaoPercentualLiquido` é `null` quando `ladoA.totais.liquidoCentavos == 0`):
```json
{
  "ladoA": {
    "totais": { "quantidade": 36, "brutoCentavos": 7828838038, "descontoCentavos": 239672940, "liquidoCentavos": 7589165098 },
    "cobertura": { "de": "2025-07", "ate": "2025-07", "faltantes": [], "cobertos": [ ... ] },
    "resumo": [ ... ]
  },
  "ladoB": {
    "totais": { "quantidade": 20, "brutoCentavos": 4571046523, "descontoCentavos": 3791400, "liquidoCentavos": 4567255123 },
    "cobertura": { "de": "2025-07", "ate": "2025-07", "faltantes": [], "cobertos": [ ... ] },
    "resumo": [ ... ]
  },
  "diferenca": {
    "quantidade": -16,
    "brutoCentavos": -3257791515,
    "descontoCentavos": -235881540,
    "liquidoCentavos": -3021909975,
    "variacaoPercentualLiquido": -39.82
  }
}
```

---

### 5.6 Atualização do FNS (Manual e Progresso)

#### `POST /api/atualizacoes`
Dispara sincronização assíncrona com o FNS. Parâmetros opcionais: `de`, `ate`, `tipoConsulta` (repetível).
- Sem datas: atualiza da faixa padrão (`2020-01`) até o mês corrente.
- Sem `tipoConsulta`: atualiza `2` e `3`.
- Respostas: `202 Accepted` (com header `Location: /api/atualizacoes`) ou `409 Conflict` se já houver uma atualização em andamento.

#### `GET /api/atualizacoes`
Retorna o estado atual da atualização na sessão (`OCIOSO`, `EM_ANDAMENTO`, `CONCLUIDA`, `FALHOU`).
```json
{
  "estado": "EM_ANDAMENTO",
  "origem": "MANUAL",
  "inicio": "2026-12-06T02:00:00Z",
  "fim": null,
  "periodosConsultados": 1,
  "periodosSolicitados": 2,
  "registrosGravados": 978,
  "periodoEmConsulta": "2004-02",
  "mensagem": null,
  "tipoConsultaEmConsulta": 2
}
```

---

### 5.7 Fontes Complementares (Rotas Separadas)

#### `GET /api/repasses-anuais`
Parâmetros: `ano` (obrigatório), `municipio` (opcional, código IBGE), `bloco` (opcional). Retorna `RepasseAnual[]`. Consulte os anos importados em `GET /api/fontes`.

#### `GET /api/transferencias-cgu`
Parâmetros: `mes` (obrigatório, `AAAA-MM`), `municipio` (opcional, código SIAFI, nome do município ou `AL` para linhas estaduais), `limite` (`1`–`500`, padrão `100`), `deslocamento` (`>= 0`, padrão `0`). Consulte os períodos disponíveis e o aviso de cobertura parcial em `GET /api/fontes`.

---

## 6. Padrão de erros HTTP

Todos os erros retornam JSON no formato `{ "erro": "mensagem em português" }`:

| Código | Significado |
| --- | --- |
| `400` | Parâmetro desconhecido, vazio, repetido indevidamente, data/número inválido, ordenação inválida ou comparação sem lado A/B |
| `403` | Host ou `Origin` não autorizado (configure `--origem-permitida` para front-end local separado) |
| `404` | Rota desconhecida ou `id` de lançamento inexistente |
| `405` | Método HTTP não suportado pela rota (header `Allow` informa os permitidos) |
| `409` | Tentativa de iniciar `POST /api/atualizacoes` enquanto outra atualização está em andamento |
| `500` | Falha inesperada ao consultar o banco SQLite local |

---

## 7. Tipos TypeScript prontos para o Front-End

```ts
export type TipoConsultaId = 2 | 3;

export interface MunicipioOpcao {
  codigo: string; // IBGE 7 dígitos (ex.: "2704302") ou "AL"
  nome: string;
}

export interface AcaoOpcao {
  codigo: string | null;
  nome: string;
}

export interface OpcoesResponse {
  fundoEstadual: MunicipioOpcao;
  municipios: MunicipioOpcao[];
  tiposConsulta: { id: TipoConsultaId; nome: string }[];
  blocos: string[];
  tiposRepasse: string[];
  componentes: string[];
  acoes: AcaoOpcao[];
  esferas: string[];
}

export interface Totais {
  quantidade: number;
  brutoCentavos: number | null;
  descontoCentavos: number | null;
  liquidoCentavos: number;
}

export interface Repasse {
  codigoMunicipio: string;
  municipio: string;
  bloco: string;
  tipoRepasse: string;
  brutoCentavos: number | null;
  descontoCentavos: number | null;
  liquidoCentavos: number;
  detalhes: Record<string, string>;
}

export interface LinhaRepasse {
  id: number;
  ano: number;
  mes: number;
  tipoConsulta: TipoConsultaId;
  repasse: Repasse;
}

export interface PaginaRepasses {
  itens: LinhaRepasse[];
  total: number;
  limite: number;
  deslocamento: number;
}

export interface ResumoGrupo extends Totais {
  ano: number;
  mes: number;
  tipoConsulta: TipoConsultaId;
  bloco: string;
  tipoRepasse: string;
}

export interface ResumoMunicipio extends Totais {
  codigoMunicipio: string;
  municipio: string;
}

export interface Competencia {
  ano: number;
  mes: number;
  tipoConsulta: TipoConsultaId;
}

export interface CoberturaItem extends Competencia {
  fonte: string;
  quantidade: number;
  atualizadaEm: string;
}

export interface CoberturaRecorte {
  de: string; // "AAAA-MM"
  ate: string; // "AAAA-MM"
  faltantes: Competencia[];
  cobertos: CoberturaItem[];
}

export interface ComparacaoResponse {
  ladoA: { totais: Totais; cobertura: CoberturaRecorte; resumo: ResumoGrupo[] };
  ladoB: { totais: Totais; cobertura: CoberturaRecorte; resumo: ResumoGrupo[] };
  diferenca: {
    quantidade: number;
    brutoCentavos: number | null;
    descontoCentavos: number | null;
    liquidoCentavos: number;
    variacaoPercentualLiquido: number | null;
  };
}

export interface InventarioFontes {
  fnsMensal: {
    competencias: number;
    quantidadeRepasses: number;
    modalidades: {
      tipoConsulta: TipoConsultaId;
      nome: string;
      de: string;
      ate: string;
      competencias: number;
      quantidadeRepasses: number;
      ultimaAtualizacao: string;
    }[];
  };
  fnsAnual: {
    fonteId: number;
    nomeFonte: string;
    anoReferencia: number;
    nomeArquivo: string;
    sha256: string;
    importadaEm: string;
    quantidadeAlagoas: number;
  }[];
  cguMensal: {
    aviso: string;
    periodos: {
      fonteId: number;
      periodoReferencia: string;
      nomeArquivo: string;
      urlFonte: string;
      sha256: string;
      importadaEm: string;
      quantidadeAlagoasFns: number;
    }[];
  };
}

export interface SituacaoAtualizacao {
  estado: 'OCIOSO' | 'EM_ANDAMENTO' | 'CONCLUIDA' | 'FALHOU';
  origem: 'MANUAL' | 'AUTOMATICA' | null;
  inicio: string | null;
  fim: string | null;
  periodosConsultados: number;
  periodosSolicitados: number;
  registrosGravados: number;
  periodoEmConsulta: string | null;
  mensagem: string | null;
  tipoConsultaEmConsulta: TipoConsultaId | null;
}
```
