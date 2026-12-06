<div align="center">

<img src="frontend/assets/logo/logo-yh-escura.svg" alt="FNS Repasses Alagoas — Logo YH" width="76" />

# FNS Repasses · Alagoas

**Plataforma local, offline-first e de alta performance para transparência, análise territorial e auditoria de repasses do Fundo Nacional de Saúde (FNS) aos 102 municípios de Alagoas e ao Fundo Estadual de Saúde (`AL`).**

[![Java 17+](https://img.shields.io/badge/Java-17%2B-142B5B?style=for-the-badge&logo=openjdk&logoColor=white)](Projeto%20FNS%20Repasses/pom.xml)
[![SQLite v5](https://img.shields.io/badge/SQLite-v5%20Local%20Offline-1D70B8?style=for-the-badge&logo=sqlite&logoColor=white)](status.md)
[![Front-End](https://img.shields.io/badge/HTML5%20%C2%B7%20CSS3%20%C2%B7%20ES%20Modules-Zero%20Build-DEB03C?style=for-the-badge&logo=javascript&logoColor=22281E)](frontend/index.html)
[![Testes Back-End](https://img.shields.io/badge/Testes%20API-27%2F27%20Aprovados-3B8744?style=for-the-badge)](Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/BackendIntegracaoTest.java)
[![Malha IBGE](https://img.shields.io/badge/Mapa%20IBGE-102%20Munic%C3%ADpios%20AL-C82333?style=for-the-badge)](frontend/js/alagoas-map-data.js)
[![Relatórios PDF](https://img.shields.io/badge/PDFs%20A4-6%20Modelos%20%C2%B7%201%20Clique-142B5B?style=for-the-badge)](frontend/js/reports-pdf.js)

<br />

<img src="docs/screenshots/visao-geral-desktop.png" alt="FNS Repasses Alagoas — Visão Geral e Mapa Oficial IBGE dos 102 Municípios" width="100%" />

</div>

---

## Por que o FNS Repasses existe?

Consultar transferências federais do SUS diretamente nos portais oficiais para acompanhar gestões municipais ou realizar auditoria histórica exige navegar por consultas lentas, paginadas mês a mês e sem visão consolidada por território.

O **FNS Repasses · Alagoas** resolve esse problema trazendo **mais de 23 anos de dados oficiais do FNS (`jan/2004` a `dez/2026`, +452 mil lançamentos)** para um painel local **100% offline**, com respostas em milissegundos, **precisão contábil exata em centavos**, separação rigorosa entre o **Fundo Estadual (`AL`)** e **Maceió (`2704302`)**, mapa coroplético oficial do IBGE com todos os **102 municípios de Alagoas** e geração de **6 relatórios executivos em PDF A4 com 1 clique**.

---

## Principais Recursos

### 1. Visão Geral & Mapa Oficial IBGE (102 Municípios)
- **Malha vetorial oficial do IBGE (`UF 27`) embutida 100% offline** — todos os **102 municípios** de Alagoas representados `1:1` em 4 faixas coropléticas, com tooltip individual e clique direto abrindo o dashboard do município.
- **Isolamento territorial rigoroso (`AL ≠ Maceió`):** o **Fundo Estadual de Saúde (`AL`)** aparece em card próprio fora do mapa municipal e nunca é somado a Maceió (`2704302`).
- **Evolução Mensal interativa:** clique em qualquer barra mensal para abrir o **Card do Mês** com a divisão imediata entre Estado (`AL`), Municípios e Outros Pagamentos.

### 2. Raio-X por Município (1 de 102)
- Painel exclusivo por município (excluindo o Estado `AL`) com **evolução empilhada** (Fundo a Fundo + Outros Pagamentos) + **linha de média mensal**, localização exata no mapa de Alagoas, comparativo frente à média dos 102 municípios, distribuição por **Componentes SUS**, gráfico divergente mensal (*pra cima = alta, pra baixo = queda*) e **Top 5 Ações e Programas**.

### 3. Explorador de Lançamentos & 11 Filtros Avançados FNS
- Pesquisa instantânea sobre centenas de milhares de registros graças a **índices de expressão no SQLite v5** (`< 20 ms`):
  - **Classificação SUS:** `bloco`, `componente/grupo`, `acao` (nome ou código), `esfera`, `tipoRepasse` e `tipoConsulta` (Fundo a Fundo / Outros Pagamentos).
  - **Beneficiário & Documentos:** `documento` (CPF/CNPJ/UG com ou sem pontuação), `entidade`, `processo`, `proposta`, `portaria`, `ordemBancaria`, faixa `dataObDe`/`dataObAte` e busca textual livre.
- **Detalhe completo da Ordem Bancária (OB):** beneficiário, banco, agência, conta, processo, proposta, portaria e valores bruto/desconto/líquido.
- **Exportação CSV UTF-8 com BOM** (abre com acentos perfeitos no Excel e proteção contra fórmulas).

### 4. Comparativo Lado a Lado (`A × B`)
- Compare **dois períodos** (ex.: `2024 × 2025`) ou **dois territórios** (ex.: `Maceió × Fundo Estadual AL`) com cálculo de diferença absoluta, variação percentual destacada em **verde (alta)** e **vermelho Alagoas (queda)** e gráfico divergente mês a mês e por indicador.

### 5. Cobertura em 3 Estados, Sincronização FNS & 6 Relatórios PDF A4
- **Cobertura transparente em 3 estados:** distingue explicitamente mês **coberto com pagamentos**, mês **consultado com zero pagamentos** e mês **ausente** (fora dos totais).
- **Atualização sob demanda com o Portal FNS:** baixe novos meses direto pela interface acompanhando o progresso em tempo real sem bloquear consultas.
- **6 modelos oficiais de PDF A4 com download direto em 1 clique** (sem diálogo de impressão, gerados localmente em formato vetorial A4):
  1. **`PDF 01 · Resumido`** — Executivo em 1 página A4 cheia (KPIs, Top 7, evolução mensal, blocos e síntese).
  2. **`PDF 02 · Detalhado`** — Relação analítica multi-página com cabeçalho repetido e verificação silenciosa de consistência.
  3. **`PDF 03 · Comparativo A × B`** — Comparação lado a lado em 1 página A4 com gráfico divergente.
  4. **`PDF 04 · Relatório do Município`** — Raio-X municipal em 1 página A4 com evolução empilhada, componentes e Top 5 ações.
  5. **`PDF 05 · Ficha do Pagamento / OB`** — Comprovante individual de repasse em 1 página A4 com peso no destino e em Alagoas.
  6. **`PDF 06 · ★ Relatório Completo (Dossiê A4)`** — Dossiê integral multi-página combinando resumo executivo, gráficos, sazonalidade, ranking e relação completa de lançamentos.

### 6. Identidade Visual Neo-Pop (`Alagoas × Portfólio`) & Mobile `390px`
- Controles **100% customizados** (zero `<select>`, datepicker ou scrollbar nativa do sistema operacional): dropdowns com busca sem acento, grade mensal `4×3` com destaque de intervalo, scrollbars Neo-Pop, bandeira de Alagoas em tecido 60fps (`Canvas 2D HiDPI`), brilho especular na logo `YH` e layout responsivo completo para Mobile com barra inferior de 5 abas.

---

## Galeria de Telas

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>02 · Raio-X do Município (1 de 102)</strong><br />
      <img src="docs/screenshots/dashboard-municipio.png" alt="Dashboard do Município — FNS Repasses" />
    </td>
    <td width="50%" valign="top">
      <strong>04 · Comparativo Lado a Lado (A × B)</strong><br />
      <img src="docs/screenshots/comparativo-lado-a-lado.png" alt="Comparativo A x B — FNS Repasses" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Controles Neo-Pop Customizados (Seletor de Período 4×3)</strong><br />
      <img src="docs/screenshots/controles-neopop.png" alt="Seletor de Período Neo-Pop — FNS Repasses" />
    </td>
    <td width="50%" valign="top">
      <strong>Relatórios A4 (6 Modelos · Download Direto em 1 Clique)</strong><br />
      <img src="docs/screenshots/relatorio-pdf-a4.png" alt="Relatório Executivo PDF A4 — FNS Repasses" />
    </td>
  </tr>
</table>

<details>
<summary><strong>Ver versão Mobile responsiva (390px · Bottom Nav de 5 itens)</strong></summary>
<br />
<p align="center">
  <img src="docs/screenshots/mobile-responsivo.png" alt="Versão Mobile Responsiva — FNS Repasses" width="320" />
</p>
</details>

---

## Arquitetura & Rigor Técnico

```mermaid
flowchart LR
    FNS["API Oficial do FNS<br/>(Consulta Detalhada)"] --> Coletor["Coletor & Reconciliador<br/>Java 17"]
    Coletor --> DB[("SQLite v5 Local<br/>Índices de Expressão · Offline")]
    DB --> API["API HTTP Local<br/>127.0.0.1:8765"]
    API <--> Proxy["Front-End Server & Proxy<br/>dev-server.py · 127.0.0.1:5173"]
    Proxy --> UI["SPA HTML5 · CSS3 · ES Modules<br/>Zero Build · 102 Municípios IBGE"]
    Proxy --> PDF["Gerador Vetorial A4<br/>6 Modelos PDF · 1 Clique"]
```

### Garantias de Domínio & Engenharia
- **Precisão contábil absoluta:** todos os valores trafegam e são totalizados em **centavos inteiros (`long`)** — nunca há soma de ponto flutuante (`float`).
- **Zero dependências de build no Front-End:** HTML5, CSS3 e JavaScript ES Modules puros — sem `node_modules`, sem bundler, carregamento inicial em `< 1 segundo`.
- **Reconciliação auditada no Back-End:** preserva parcelas municipais detalhadas, elimina duplicidade conhecida do FNS no Fundo Estadual, valida paginação da origem e preserva explicitamente a categoria **`Sem bloco informado pelo FNS`**.
- **27 testes automatizados de integração** no back-end Java (`./mvnw clean verify`) cobrindo coleta, reconciliação, filtros, paginação, exportação CSV, comparativo e CORS local.

---

## Como Rodar na Sua Máquina

### Pré-requisitos
- **Java 17+** (`java -version`)
- **Python 3** (`python3 --version`) — usado apenas com biblioteca padrão (`stdlib`, zero `pip install`)
- *(Opcional para download direto de PDF em 1 clique)* Chromium, Google Chrome, Brave ou Edge instalado localmente (caso contrário, o painel utiliza a impressão A4 nativa do navegador automaticamente).

### Opção 1 — Execução em 1 Clique (macOS / Linux)

```bash
git clone https://github.com/briito-yuri/FNSSystem.git
cd FNSSystem
./iniciar-sistema.command
```

> No **macOS**, você também pode dar **duplo clique** em `iniciar-sistema.command` direto no Finder.  
> O script compila o JAR automaticamente na primeira execução (se ainda não existir), sobe o Back-End (`127.0.0.1:8765`), sobe o Front-End com proxy (`127.0.0.1:5173`) e abre o painel automaticamente no navegador.

### Opção 2 — Execução Manual (Windows / Linux / macOS)

```bash
# Terminal 1 — Compilar e subir o Back-End (porta 8765)
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — Subir o Front-End + Proxy local (porta 5173)
python3 frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765
```

Depois, abra **`http://127.0.0.1:5173/`** no navegador.

### Primeira Carga de Dados Locais
Para manter o repositório leve, o banco SQLite (`Projeto FNS Repasses/dados/fns-repasses.sqlite`) não é versionado no Git. Ao abrir o sistema pela primeira vez:
- Acesse a aba **`05 · Fontes & PDF`** e clique em **`Atualizar do Portal FNS`** para baixar o período desejado (ex.: `2025-01` a `2025-12` ou todo o histórico `2004-01` a `2026-12`), **ou**
- Execute via linha de comando:
  ```bash
  cd "Projeto FNS Repasses"
  java -jar target/fns-repasses.jar atualizar --de 2025-01 --ate 2025-12
  ```

---

## Estrutura do Projeto

```text
FNSSystem/
├── iniciar-sistema.command        # Inicializador em 1 clique (Back-End + Front-End + navegador)
├── iniciar-backend.command        # Inicializador dedicado apenas da API Java local
├── frontend/                      # Aplicação Front-End (HTML5 · CSS3 · JS ES Modules puro)
│   ├── index.html                 # Shell unificado (5 abas fichário Desktop + Bottom Nav Mobile)
│   ├── dev-server.py              # Servidor estático + proxy /api/* + gerador PDF A4 offline
│   ├── assets/logo/               # Assets vetoriais oficiais da marca YH
│   ├── css/                       # Design system modular (tokens, base, layout, components, animations, print)
│   └── js/                        # api, state, formatters, alagoas-map-data (102 IBGE), charts, neo-controls, reports-pdf e views/
├── Projeto FNS Repasses/          # Back-End Java 17 + SQLite v5 + Coletor FNS + 27 testes Maven
├── docs/screenshots/              # Capturas reais do sistema para documentação
├── CONTRATO-API-FRONTEND.md       # Referência completa de rotas, filtros, regras e tipos da API
└── status.md                      # Posição técnica, cobertura histórica e reconciliação dos dados
```

---

## Documentação Técnica

- **[Contrato Completo da API](CONTRATO-API-FRONTEND.md)** — catálogo de endpoints, filtros repetíveis, exemplos reais de JSON e tipos TypeScript.
- **[Status & Reconciliação Histórica](status.md)** — cobertura da base (2004–2026), auditoria de integridade e reconciliação de Fundo a Fundo.
- **[Guia Técnico do Back-End](Projeto%20FNS%20Repasses/README.md)** — comandos CLI de coleta, importadores complementares e suíte Maven.

---

## Autor

Projeto idealizado, desenhado e desenvolvido por **Yuri Henrique**.

[![Portfólio](https://img.shields.io/badge/Portf%C3%B3lio-DEB03C?style=for-the-badge&logo=googlechrome&logoColor=22281E)](https://briito-yuri.github.io/brito-yuri/)
[![GitHub](https://img.shields.io/badge/GitHub-142B5B?style=for-the-badge&logo=github&logoColor=white)](https://github.com/briito-yuri)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-1D70B8?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/yuri-h-santos/)
