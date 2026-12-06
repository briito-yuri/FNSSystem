# Time Backend

| Papel | Responsabilidade nesta etapa |
| --- | --- |
| [Liderança de back-end](Levantamento%20T%C3%A9cnico.md) | Levantamento técnico, coordenação do escopo e acompanhamento da entrega |
| [Engenharia Java](Engenharia%20Java/README.md) | Aplicação Java, API local, agendamento, persistência e consultas SQLite |
| [Engenharia de Dados](Engenharia%20de%20Dados/README.md) | Fonte oficial, coleta, tratamento e conferência dos registros do FNS |
| [DevOps](DevOps/README.md) | Build, empacotamento e execução da carga inicial |
| [QA](QA/README.md) | Validação da atualização, das consultas e da preservação dos dados em caso de falha |

Cada papel técnico foi executado em uma sessão de subagente. As pastas acima registram as entregas e as verificações de cada sessão. O código e as instruções de execução estão no [Projeto FNS Repasses](../Projeto%20FNS%20Repasses/README.md).

Veja o ponto de retomada e os trabalhos pendentes em [Continuidade do Projeto](Continuidade%20do%20Projeto.md).

## Estado do trabalho em 5 de dezembro de 2026

- **Java:** esquema v4, importador CGU mensal e rota `/api/transferencias-cgu` prontos. As fontes FNS mensais, anuais e CGU ficam em tabelas separadas.
- **Interface:** raiz local conectada à API com filtros, indicadores, evolução, tabela paginada, atualização e impressão.
- **Dados:** após o usuário informar o retorno do FNS, a página e `/recursos/anos` responderam HTTP 200. Outros Pagamentos jan/2004 e jul/2025 foram carregados de verdade e conferidos: 24/R$ 325.079,98 e 114/R$ 8.980.354,22. Campos de entidade, documento e dados bancários estão preservados; em jul/2025 há 4 CPFs e 110 CNPJs.
- **CGU:** carga solicitada de 2020-01 a 2026-12 parou em 2022-04 por AWS WAF (HTTP 405 “Human Verification”). Foram importados e conferidos os 27 meses de 2020-01 a 2022-03: 31.958 linhas, R$ 4.823.048.182,32, CSV e SQLite coincidentes por mês. O arquivo existente 2025-07 também é mantido em partição independente.
- **QA:** SQLite e API local conferidos nos dois períodos de referência; julho foi reimportado sem duplicação. `./mvnw -B -ntp clean verify` passou novamente após atualizar as evidências, com 12 testes aprovados.
- **DevOps:** migração local v1→v4 manteve 136.497 registros FNS; a base anual v3→v4 manteve os dados anuais. Bancos e arquivos de entrada não são versionados.

O próximo marco é ampliar a cobertura mês a mês pela Consulta Detalhada. A série CGU permanece separada e não se soma aos valores FNS.
