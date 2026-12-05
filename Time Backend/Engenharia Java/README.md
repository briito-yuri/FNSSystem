# Engenharia Java

Responsável pela persistência SQLite, pelas consultas e pelo funcionamento da API local, da linha de comando e do agendamento de atualizações.

## Implementação e revisão

- Implementei a substituição transacional dos dados de cada período, o registro de cobertura de meses sem pagamentos e as consultas paginadas e agrupadas por mês, bloco e tipo de repasse. Os valores são armazenados em centavos. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java) · [FiltroConsulta.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/FiltroConsulta.java)
- Assumi a manutenção da API local existente, revisei seus filtros, paginação, consulta de cobertura e acionamento da atualização. Ajustei a validação de origem local para o formato de endereço da porta HTTP 80. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)
- Revisei o agendamento e a execução pela linha de comando. Cada mês é gravado depois da validação da resposta completa da fonte. A trava por banco impede atualizações simultâneas, inclusive quando CLI e API abrem o mesmo arquivo. [Atualizador.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Atualizador.java) · [Aplicacao.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Aplicacao.java)

O estado de `GET /api/atualizacoes` acompanha as atualizações da instância da API que atende à chamada. Uma atualização iniciada pela CLI apresenta o progresso no terminal. A API pode consultar os meses já gravados no SQLite durante uma atualização.

## Modalidades e histórico

- Implementei a migração transacional para o esquema 2. Pagamentos existentes e meses já conferidos recebem o código 2 do Fundo a Fundo. A cobertura de Outros Pagamentos, código 3, é registrada separadamente por mês. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java)
- As datas explícitas de consulta e atualização aceitam anos históricos publicados pelo FNS. `de=2004&ate=2006` abrange o período de janeiro de 2004 a dezembro de 2006. Também é possível escolher meses específicos. Janeiro de 2020 permanece como ponto de partida padrão da atualização quando a data inicial é omitida. [Intervalo.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Intervalo.java)
- A API aceita seleções combinadas por modalidade, bloco e tipo de repasse. `GET /api/totais` calcula o agregado da seleção. `GET /api/opcoes` usa o recorte da consulta para listar os rótulos de blocos e tipos de repasse encontrados nos dados locais. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)

Exemplo de coleta pelo terminal para um mês histórico de Fundo a Fundo.

```bash
java -jar target/fns-repasses.jar atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 2
```

## Verificação

- Compilei a persistência com destino Java 17 e validei a recriação de um intervalo sem duplicatas, a preservação dos dados após uma falha de gravação, os filtros por nome, código IBGE e Fundo Estadual, a paginação e os valores em centavos.
- Compilei a alteração do servidor isoladamente e verifiquei respostas HTTP para origem local e outra origem em uma porta dinâmica. O sistema operacional negou a abertura da porta 80 para o teste de escuta nessa porta.
