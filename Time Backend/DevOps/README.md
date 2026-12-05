# DevOps

O build compila o back-end para Java 17, roda os testes e empacota as dependências em `target/fns-repasses.jar`. O JAR contém o driver SQLite JDBC 3.54.1.0 e suas bibliotecas nativas. A execução local usa Java 17 ou superior. [Configuração do build](../../Projeto%20FNS%20Repasses/pom.xml)

O wrapper usa Maven 3.9.16, verifica a soma SHA-256 da distribuição no primeiro download e usa `.mvn-cache` para o Maven e as dependências. O wrapper foi executado em macOS arm64 com JDK 27 e compilação para Java 17. [Configuração do wrapper](../../Projeto%20FNS%20Repasses/.mvn/wrapper/maven-wrapper.properties)

## Build e execução

Execute de dentro da pasta `Projeto FNS Repasses`.

```bash
mkdir -p target/tmp
./mvnw -B -ntp -Djava.io.tmpdir=target/tmp package
java -jar target/fns-repasses.jar servir
```

O aplicativo cria o banco SQLite em `dados/fns-repasses.sqlite` e atende em `http://127.0.0.1:8765` por padrão. O [guia do projeto](../../Projeto%20FNS%20Repasses/README.md) descreve os comandos de atualização, os filtros e as opções para mudar o banco ou a porta.

## Verificações

Em 5 de dezembro de 2026, `./mvnw -B -ntp clean verify` terminou em `BUILD SUCCESS`, com 10 testes e nenhuma falha, erro ou teste ignorado. O JAR também executou a importação local dos arquivos oficiais anuais de 2020 CSV e 2025 XLSX. O banco local `dados/anual-fns.sqlite` e os arquivos de entrada em `dados/fontes/` são ignorados pelo Git.

O XLSX anual de 2025 exigiu `-Xmx4g` neste ambiente, e o importador reconhece `-` como valor ausente em campo monetário ou de data. As somas foram conferidas por SQL no SQLite; `PRAGMA integrity_check` retornou `ok`. A tela de Consulta Detalhada observada pelo usuário fica parada em “Aguarde”, portanto a importação e validação de pagamentos mensais reais continua pendente. [Relatório de QA](../QA/README.md)

## Versionamento e continuidade

O repositório privado versiona `Projeto FNS Repasses` e `Time Backend`. A base local, os arquivos de pesquisa, os caches e os artefatos de build são excluídos pelo Git. O fluxo de retomada está documentado no [plano de continuidade](../Continuidade%20do%20Projeto.md). [Levantamento técnico](../Levantamento%20T%C3%A9cnico.md)
