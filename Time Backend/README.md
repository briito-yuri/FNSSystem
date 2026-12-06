# Time Backend

| Papel | Responsabilidade nesta etapa |
| --- | --- |
| [Liderança de back-end](Levantamento%20T%C3%A9cnico.md) | Levantamento técnico, coordenação do escopo e acompanhamento da entrega |
| [Engenharia Java](Engenharia%20Java/README.md) | Aplicação Java, API local, agendamento, persistência e consultas SQLite |
| [Engenharia de Dados](Engenharia%20de%20Dados/README.md) | Fonte oficial, coleta, tratamento e conferência dos registros do FNS |
| [DevOps](DevOps/README.md) | Build, empacotamento e execução da carga inicial |
| [QA](QA/README.md) | Validação da atualização, das consultas e da preservação dos dados em caso de falha |

As pastas acima registram as entregas e verificações de cada função. Para retomar o trabalho, comece pelo status e pela passagem do projeto. O guia de execução e o histórico de decisões complementam esses dois documentos. [Status do projeto](../status.md) · [Passagem do Projeto](Passagem%20do%20Projeto.md) · [Guia de execução](../Projeto%20FNS%20Repasses/README.md) · [Continuidade do Projeto](Continuidade%20do%20Projeto.md)

## Estado do trabalho em 5 de dezembro de 2026

- **Dados do FNS.** A carga original cobriu 276 competências por modalidade, de jan/2004 a dez/2026. O coletor passou a tratar sobreposições entre consultas por entidade e a pedir uma página completa quando o FNS anuncia várias páginas. Na cópia reimportada, Fundo a Fundo teve 978 lançamentos em jan/2004 e 988 em fev/2004. Os dois valores líquidos conferiram com a consulta estadual. As 33 competências reprocessadas foram verificadas numa cópia e aplicadas ao banco padrão. A base atual contém 452.922 lançamentos em 552 competências por modalidade e mês. [Revisão da entrega](Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)
- **API completa e pronta para o Front-End.** Além das rotas originais, a API entrega `id` e `GET /api/repasses/{id}`, busca textual e ordenação, `GET /api/resumo/municipios`, `GET /api/repasses/exportar.csv`, `GET /api/comparacao`, `GET /api/fontes` e CORS local configurável via `--origem-permitida`. [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md) · [Guia de uso e API](../Projeto%20FNS%20Repasses/README.md)
- **CGU e agregados anuais.** As fontes ficam em tabelas e rotas próprias no esquema v4. A série CGU importada abrange jan/2020 a mar/2022 e jul/2025. Os 27 meses consecutivos somaram 31.958 linhas e R$ 4.823.048.182,32, conferidos por mês com os arquivos de origem. [Engenharia de Dados](Engenharia%20de%20Dados/README.md)
- **Validação e publicação.** O build completo passou com 26 testes (`f1355fb`). Todos os endpoints foram validados no JAR sobre uma cópia íntegra da base padrão (452.922 lançamentos). O trabalho está publicado na branch `feat/backend-fns`. [QA](QA/README.md) · [Branch publicada](https://github.com/briito-yuri/FNSSystem/tree/feat/backend-fns)

Com o back-end encerrado, a próxima frente é o desenvolvimento do front-end dedicado a partir do [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md). [Passagem do Projeto](Passagem%20do%20Projeto.md)
