[English](README.md) | **Português** | [Deutsch](README.de.md) | [Français](README.fr.md)

# FNS Repasses — Alagoas

Aplicação local para consultar e analisar repasses federais do Fundo Nacional de Saúde (**FNS**) destinados aos **102 municípios de Alagoas** e ao **Fundo Estadual de Saúde (`AL`)**.

Criei o projeto porque consultar o histórico de repasses do SUS direto no portal oficial é lento e preso a buscas paginadas curtas. Aqui os dados ficam salvos localmente em SQLite — depois de sincronizados, mais de 20 anos de histórico (2004–2026, ~452 mil lançamentos) respondem em milissegundos e funcionam totalmente sem internet.

![Visão Geral e Mapa IBGE de Alagoas](docs/screenshots/visao-geral-desktop.png)

## O que tem no projeto

- **Visão Geral e mapa com os 102 municípios:** Mapa coroplético montado com a malha oficial do IBGE para Alagoas (100% offline). Clicar em qualquer município abre direto o painel dele. O Fundo Estadual (`AL`) fica sempre separado de Maceió (`2704302`).
- **Painel por município:** Visão individual de 1 dos 102 municípios (sem misturar verba estadual), com evolução mensal empilhada (Fundo a Fundo + Outros Pagamentos), linha de média mensal, componentes SUS, variação mês a mês e top 5 ações/programas.
- **Lançamentos e filtros completos:** Busca textual e ordenação sobre toda a base com filtros por período, território, modalidade, bloco, componente/grupo, ação (código ou nome), CPF/CNPJ/UG, entidade, esfera, processo, proposta, portaria, ordem bancária (OB) e data da OB. Inclui detalhe completo do pagamento e exportação em CSV (UTF-8 com BOM).
- **Comparativo lado a lado:** Permite comparar dois períodos ou dois territórios mostrando diferença absoluta, variação percentual e gráficos divergentes.
- **Cobertura, sincronização e relatórios PDF:** Mostra mês a mês o que já foi baixado, o que foi consultado com zero repasses e o que ainda falta; permite atualizar novos meses direto do FNS e baixar **6 modelos de PDF A4** em um clique (Resumido, Detalhado multi-página, Comparativo A×B, Relatório do Município, Ficha da OB e Relatório Completo).
- **Front-end sem build:** HTML, CSS e JavaScript (ES Modules) puros, com selects customizados com busca, seletor de período em grade `4×3`, scrollbars próprias e layout responsivo para celular.

## Capturas de tela

| Painel do município | Comparativo lado a lado |
| --- | --- |
| ![Painel do município](docs/screenshots/dashboard-municipio.png) | ![Comparativo lado a lado](docs/screenshots/comparativo-lado-a-lado.png) |

| Seletor de período | Prévia de relatório PDF A4 |
| --- | --- |
| ![Seletor de período](docs/screenshots/controles-neopop.png) | ![Relatório PDF A4](docs/screenshots/relatorio-pdf-a4.png) |

<details>
<summary>Versão Mobile (390px)</summary>
<br />
<img src="docs/screenshots/mobile-responsivo.png" alt="Versão Mobile" width="300" />
</details>

## Como rodar localmente

### Requisitos
- **Java 17+**
- **Python 3** (só biblioteca padrão, sem instalar pacotes)
- Opcional: Chromium, Chrome, Brave ou Edge instalado para baixar o arquivo `.pdf` direto em 1 clique (caso contrário, o sistema usa a impressão A4 do navegador).

### Jeito rápido (macOS / Linux)

```bash
git clone https://github.com/briito-yuri/FNSSystem.git
cd FNSSystem
./iniciar-sistema.command
```

No macOS também dá para abrir com dois cliques em `iniciar-sistema.command` pelo Finder. O script compila o JAR na primeira vez se precisar, sobe a API Java em `127.0.0.1:8765`, sobe o front-end com proxy em `127.0.0.1:5173` e já abre o navegador.

### Rodando manualmente (Windows / Linux / macOS)

```bash
# Terminal 1 — compilar e subir o back-end Java
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --porta 8765 --intervalo-minutos 0

# Terminal 2 — subir o front-end + proxy para /api
python3 frontend/dev-server.py --porta 5173 --api-url http://127.0.0.1:8765
```

Depois é só acessar `http://127.0.0.1:5173/`.

### Primeira carga de dados

O banco SQLite local fica fora do Git para o repositório não ficar pesado. Quando abrir pela primeira vez, vá na aba **05 · Fontes & PDF** para baixar o período que quiser, ou rode pelo terminal:

```bash
cd "Projeto FNS Repasses"
java -jar target/fns-repasses.jar atualizar --de 2025-01 --ate 2025-12
```

## Estrutura do repositório

```text
FNSSystem/
├── iniciar-sistema.command   # Sobe back-end e front-end juntos
├── iniciar-backend.command   # Sobe apenas a API Java
├── frontend/                 # HTML, CSS, ES Modules, malha IBGE e dev-server.py
├── Projeto FNS Repasses/     # Coletor Java 17 + SQLite, API local e 27 testes
└── docs/screenshots/         # Prints usados na documentação
```

## Notas técnicas

- Todos os valores monetários são armazenados e somados em centavos inteiros (`long`), formatando para BRL só na exibição.
- O Fundo Estadual (`AL`) nunca é misturado a Maceió (`2704302`) em consultas, rankings, mapas ou PDFs.
- Lançamentos publicados sem bloco no FNS são preservados como `Sem bloco informado pelo FNS`.
- Testes de integração do back-end: `./mvnw -B -ntp clean verify` (27 testes). Mais detalhes da API e CLI em [Projeto FNS Repasses/README.md](Projeto%20FNS%20Repasses/README.md).

## Autor

**Yuri Henrique** — [Portfólio](https://briito-yuri.github.io/brito-yuri/) · [GitHub](https://github.com/briito-yuri) · [LinkedIn](https://www.linkedin.com/in/yuri-h-santos/)
