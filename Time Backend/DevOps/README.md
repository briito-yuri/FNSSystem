# DevOps

O build compila o back-end para Java 17, roda os testes e empacota as dependências em `target/fns-repasses.jar`. O JAR contém o driver SQLite JDBC 3.54.1.0 e suas bibliotecas nativas. A execução local usa Java 17 ou superior. [Configuração do build](../../Projeto%20FNS%20Repasses/pom.xml)

O wrapper usa Maven 3.9.16, verifica a soma SHA-256 da distribuição no primeiro download e usa `.mvn-cache` para o Maven e as dependências. O wrapper foi executado em macOS arm64 com JDK 27 e compilação para Java 17. [Configuração do wrapper](../../Projeto%20FNS%20Repasses/.mvn/wrapper/maven-wrapper.properties)

O status registra a entrega publicada e a passagem orienta a retomada do reprocessamento. [Status do projeto](../../status.md) · [Passagem do Projeto](../Passagem%20do%20Projeto.md)

## Build e execução

Para iniciar o servidor local com um clique (macOS) ou um comando na raiz do repositório, use [iniciar-backend.command](../../iniciar-backend.command). Ele verifica/compila o JAR se necessário, valida se a porta está livre, mantém `--intervalo-minutos 0` por padrão para subida instantânea em desenvolvimento e libera CORS local (`5173`, `3000`, `4173`, `8080`). Aceita `--com-atualizacao`, `--intervalo-minutos`, `--porta`, `--banco`, `--origem-permitida` e as variáveis `FNS_PORTA`, `FNS_INTERVALO_MINUTOS`, `FNS_BANCO` e `FNS_ORIGENS_PERMITIDAS`.

Para executar manualmente de dentro da pasta `Projeto FNS Repasses`:

```bash
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir
```

O aplicativo cria o banco SQLite em `dados/fns-repasses.sqlite` e atende em `http://127.0.0.1:8765` por padrão. `--banco` seleciona outro arquivo, `--porta` escolhe outra porta local, `--intervalo-minutos 0` desativa o agendamento e `--origem-permitida http://localhost:5173` libera CORS para um front-end local separado. [Guia de execução e API](../../Projeto%20FNS%20Repasses/README.md) · [Contrato da API para o Front-End](../../CONTRATO-API-FRONTEND.md)

## Conferência com uma cópia do SQLite

Escolha um arquivo de destino novo. O comando `.backup` obtém uma cópia consistente, inclusive quando o SQLite usa WAL. O JAR serve a cópia em outra porta e deixa a atualização automática desligada durante a conferência.

```bash
sqlite3 -readonly dados/fns-repasses.sqlite '.backup dados/fns-repasses-validacao.sqlite'
java -jar target/fns-repasses.jar servir \
  --banco dados/fns-repasses-validacao.sqlite --porta 8766 --intervalo-minutos 0
```

Em outro terminal, verifique o serviço e a cobertura de um recorte. No navegador, abra o painel local na mesma porta para conferir os detalhes e as prévias.

```bash
curl -fsS 'http://127.0.0.1:8766/api/saude'
curl -fsS 'http://127.0.0.1:8766/api/cobertura/recorte?de=2003-12&ate=2004-01&tipoConsulta=2'
sqlite3 dados/fns-repasses-validacao.sqlite 'PRAGMA query_only=ON; PRAGMA integrity_check; PRAGMA foreign_key_check;'
```

`integrity_check` deve retornar `ok`. `foreign_key_check` deve retornar zero linhas. A cobertura do recorte distingue meses ausentes de meses processados com zero pagamentos. Para retomar a carga, informe o intervalo e a modalidade e confirme as competências gravadas após a execução. A passagem do projeto registra o reprocessamento concluído e o backup local da base anterior. [Passagem do Projeto](../Passagem%20do%20Projeto.md)

## Verificações e marcos

- A entrega publicada passou em `./mvnw -B -ntp clean verify` com 23 testes. A validação no Chromium usou o JAR e uma cópia do SQLite para conferir os detalhes, as duas prévias, a indicação das lacunas e a geração de PDF após uma nova tentativa. [Revisão da entrega](../Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega) · [QA](../QA/README.md)
- Na recarga de Fundo a Fundo, a cópia registrou 978 lançamentos em jan/2004 e 988 em fev/2004. Os totais líquidos coincidiram com o estadual. O status acompanha as demais competências do reprocessamento seletivo. [Status do projeto](../../status.md)
- A verificação anterior do importador CGU e dos arquivos anuais passou com 12 testes. O JAR executou as importações anuais de 2020 e 2025 e a importação CGU de jul/2025, com 1.094 linhas e R$ 378.840.734,05 conferidos com a leitura do arquivo. A migração da base principal de v1 para v4 preservou 136.497 pagamentos já gravados e a migração da base anual de v3 para v4 preservou os agregados anuais. O XLSX de 2025 exigiu `-Xmx4g` neste ambiente, e o importador representa `-` como valor ausente em campos de data ou valor.

## Versionamento e continuidade

O repositório privado versiona o projeto e sua documentação na branch `feat/backend-fns`. A base local, os arquivos de pesquisa, os caches e os artefatos de build são excluídos pelo Git. As últimas mudanças de coleta, painel e revisão estão em `39dbfe8`, `4439ce8` e `0bbded3`. [Branch publicada](https://github.com/briito-yuri/FNSSystem/tree/feat/backend-fns) · [Levantamento técnico](../Levantamento%20T%C3%A9cnico.md)
