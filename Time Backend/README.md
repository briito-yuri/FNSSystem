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
- **Dados:** FNS 2004–2026 importado, 276 competências por modalidade: 389.227 pagamentos Fundo a Fundo e 63.724 Outros Pagamentos. Jan/2004 e jul/2025 de Outros Pagamentos conferem com as referências. Um conflito FAF estadual jan/2004 entre query sem entidade e soma por entidade foi identificado e documentado; consultar o checkpoint antes de afirmar reconciliação estadual histórica.
- **CGU:** carga solicitada de 2020-01 a 2026-12 parou em 2022-04 por AWS WAF (HTTP 405 “Human Verification”). Foram importados e conferidos os 27 meses de 2020-01 a 2022-03: 31.958 linhas, R$ 4.823.048.182,32, CSV e SQLite coincidentes por mês. O arquivo existente 2025-07 também é mantido em partição independente.
- **QA:** SQLite, API local e cobertura histórica conferidos; julho de Outros Pagamentos foi reimportado sem duplicação. Fallback testado para esfera municipal ausente em entidades de 2018. `./mvnw -B -ntp clean verify` passou com 13 testes.
- **DevOps:** migração local v1→v4 manteve 136.497 registros FNS; a base anual v3→v4 manteve os dados anuais. Bancos e arquivos de entrada não são versionados.

O próximo marco é reconciliar a diferença estadual FAF de jan/2004 e ampliar validações estaduais em outros períodos. A série CGU permanece separada e não se soma aos valores FNS.
