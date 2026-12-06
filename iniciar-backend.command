#!/usr/bin/env bash
set -euo pipefail

DIR_RAIZ="$(cd -- "$(dirname -- "$0")" && pwd)"
DIR_PROJETO="$DIR_RAIZ/Projeto FNS Repasses"
JAR="$DIR_PROJETO/target/fns-repasses.jar"

PORTA="${FNS_PORTA:-8765}"
INTERVALO_MINUTOS="${FNS_INTERVALO_MINUTOS:-0}"
BANCO="${FNS_BANCO:-$DIR_PROJETO/dados/fns-repasses.sqlite}"
ORIGENS_PERMITIDAS="${FNS_ORIGENS_PERMITIDAS:-http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000,http://localhost:4173,http://127.0.0.1:4173,http://localhost:8080,http://127.0.0.1:8080}"

mostrar_ajuda() {
  cat <<'EOF'
Uso: ./iniciar-backend.command [opções]

Opções:
  --porta NUM                 Porta local da API (padrão: 8765 ou FNS_PORTA)
  --intervalo-minutos NUM     Intervalo do agendador FNS em minutos (padrão: 0 = desligado, ou FNS_INTERVALO_MINUTOS)
  --com-atualizacao           Ativa a atualização automática a cada 24 horas (1440 min)
  --banco CAMINHO             Caminho do arquivo SQLite (padrão: Projeto FNS Repasses/dados/fns-repasses.sqlite ou FNS_BANCO)
  --origem-permitida ORIGENS  Lista separada por vírgula de origens locais liberadas para CORS (ou FNS_ORIGENS_PERMITIDAS)
  --ajuda, -h                 Exibe esta ajuda

Variáveis de ambiente suportadas:
  FNS_PORTA, FNS_INTERVALO_MINUTOS, FNS_BANCO, FNS_ORIGENS_PERMITIDAS
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --porta)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --porta." >&2; exit 1; }
      PORTA="$2"
      shift 2
      ;;
    --intervalo-minutos)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --intervalo-minutos." >&2; exit 1; }
      INTERVALO_MINUTOS="$2"
      shift 2
      ;;
    --com-atualizacao)
      INTERVALO_MINUTOS="1440"
      shift
      ;;
    --banco)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --banco." >&2; exit 1; }
      BANCO="$2"
      shift 2
      ;;
    --origem-permitida)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --origem-permitida." >&2; exit 1; }
      ORIGENS_PERMITIDAS="$2"
      shift 2
      ;;
    --ajuda|-h)
      mostrar_ajuda
      exit 0
      ;;
    *)
      echo "Erro: opção desconhecida '$1'. Use --ajuda para ver as opções." >&2
      exit 1
      ;;
  esac
done

if ! command -v java >/dev/null 2>&1; then
  echo "Erro: Java 17 ou superior não encontrado no PATH." >&2
  exit 1
fi

if [[ ! -d "$DIR_PROJETO" ]]; then
  echo "Erro: pasta do projeto não encontrada em '$DIR_PROJETO'." >&2
  exit 1
fi

if [[ ! -f "$JAR" ]]; then
  echo "JAR não encontrado em '$JAR'. Compilando o back-end..."
  (cd "$DIR_PROJETO" && ./mvnw -B -ntp clean verify)
fi

if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORTA" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Aviso: já existe um processo ouvindo na porta $PORTA."
  echo "Confira http://127.0.0.1:$PORTA/api/saude ou escolha outra porta com --porta."
  exit 1
fi

echo "============================================================"
echo " FNS Repasses · Back-End Local (Java + SQLite)"
echo "============================================================"
echo " API:                   http://127.0.0.1:$PORTA/api/saude"
echo " Banco SQLite:          $BANCO"
if [[ "$INTERVALO_MINUTOS" == "0" ]]; then
  echo " Atualização automática: desligada (modo desenvolvimento)"
else
  echo " Atualização automática: ativa a cada $INTERVALO_MINUTOS minuto(s)"
fi
echo " Origens CORS locais:   $ORIGENS_PERMITIDAS"
echo "------------------------------------------------------------"
echo " Pressione Ctrl+C para encerrar o servidor."
echo "============================================================"

cd "$DIR_PROJETO"
ARGS=(servir --banco "$BANCO" --porta "$PORTA" --intervalo-minutos "$INTERVALO_MINUTOS")
if [[ -n "$ORIGENS_PERMITIDAS" ]]; then
  ARGS+=(--origem-permitida "$ORIGENS_PERMITIDAS")
fi

exec java -jar "$JAR" "${ARGS[@]}"
