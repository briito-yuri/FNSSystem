#!/usr/bin/env bash
set -euo pipefail

DIR_RAIZ="$(cd -- "$(dirname -- "$0")" && pwd)"
DIR_PROJETO="$DIR_RAIZ/Projeto FNS Repasses"
JAR="$DIR_PROJETO/target/fns-repasses.jar"
DEV_SERVER="$DIR_RAIZ/frontend/dev-server.py"

PORTA_API="${FNS_PORTA:-8765}"
PORTA_FRONT="${FNS_FRONT_PORTA:-5173}"
INTERVALO_MINUTOS="${FNS_INTERVALO_MINUTOS:-0}"
BANCO="${FNS_BANCO:-$DIR_PROJETO/dados/fns-repasses.sqlite}"
ABRIR_NAVEGADOR=1

BACKEND_PID=""
FRONTEND_PID=""

mostrar_ajuda() {
  cat <<'EOF'
Uso: ./iniciar-sistema.command [opções]

Sobe o Back-End (Java + SQLite) e o Front-End (HTML/CSS/JS + proxy local) juntos
e abre o painel automaticamente no navegador.

Opções:
  --porta-api NUM           Porta da API local (padrão: 8765 ou FNS_PORTA)
  --porta-front NUM         Porta do Front-End local (padrão: 5173 ou FNS_FRONT_PORTA)
  --intervalo-minutos NUM   Intervalo do agendador FNS em minutos (padrão: 0 = desligado)
  --com-atualizacao         Ativa atualização automática a cada 24 horas (1440 min)
  --banco CAMINHO           Caminho do banco SQLite
  --sem-navegador           Não abre o navegador automaticamente
  --ajuda, -h               Exibe esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --porta-api)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --porta-api." >&2; exit 1; }
      PORTA_API="$2"
      shift 2
      ;;
    --porta-front)
      [[ $# -ge 2 ]] || { echo "Erro: informe o valor de --porta-front." >&2; exit 1; }
      PORTA_FRONT="$2"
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
    --sem-navegador)
      ABRIR_NAVEGADOR=0
      shift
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

encerrar() {
  local codigo=$?
  trap - EXIT INT TERM HUP
  echo ""
  echo "Encerrando FNS Repasses..."
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
    wait "$FRONTEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
  echo "Tudo encerrado."
  exit "$codigo"
}
trap encerrar EXIT INT TERM HUP

if ! command -v java >/dev/null 2>&1; then
  echo "Erro: Java 17 ou superior não encontrado no PATH." >&2
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "Erro: python3 não encontrado no PATH." >&2
  exit 1
fi

if [[ ! -f "$DEV_SERVER" ]]; then
  echo "Erro: servidor do front-end não encontrado em '$DEV_SERVER'." >&2
  exit 1
fi

if [[ ! -f "$JAR" ]]; then
  echo "JAR do back-end não encontrado. Compilando..."
  (cd "$DIR_PROJETO" && ./mvnw -B -ntp clean verify)
fi

if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORTA_FRONT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Erro: a porta do Front-End ($PORTA_FRONT) já está em uso." >&2
  echo "Use --porta-front OUTRA_PORTA ou encerre o processo atual." >&2
  exit 1
fi

echo "============================================================"
echo " FNS Repasses · Sistema Completo (Back-End + Front-End)"
echo "============================================================"

if curl -fsS "http://127.0.0.1:$PORTA_API/api/saude" >/dev/null 2>&1; then
  echo " Back-End já estava em execução em http://127.0.0.1:$PORTA_API (reaproveitando)."
else
  if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$PORTA_API" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Erro: a porta $PORTA_API está ocupada por outro serviço." >&2
    exit 1
  fi
  echo " Subindo Back-End Java na porta $PORTA_API..."
  ORIGENS="http://localhost:$PORTA_FRONT,http://127.0.0.1:$PORTA_FRONT"
  (
    cd "$DIR_PROJETO"
    exec java -jar "$JAR" servir \
      --porta "$PORTA_API" \
      --intervalo-minutos "$INTERVALO_MINUTOS" \
      --banco "$BANCO" \
      --origem-permitida "$ORIGENS"
  ) &
  BACKEND_PID=$!

  PRONTO=0
  for _ in $(seq 1 40); do
    if curl -fsS "http://127.0.0.1:$PORTA_API/api/saude" >/dev/null 2>&1; then
      PRONTO=1
      break
    fi
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      echo "Erro: o Back-End encerrou inesperadamente ao iniciar." >&2
      exit 1
    fi
    sleep 0.5
  done

  if [[ "$PRONTO" -ne 1 ]]; then
    echo "Erro: o Back-End não respondeu em http://127.0.0.1:$PORTA_API/api/saude." >&2
    exit 1
  fi
fi

echo " Subindo Front-End + proxy na porta $PORTA_FRONT..."
python3 "$DEV_SERVER" --porta "$PORTA_FRONT" --api-url "http://127.0.0.1:$PORTA_API" &
FRONTEND_PID=$!

FRONT_PRONTO=0
for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:$PORTA_FRONT/api/saude" >/dev/null 2>&1; then
    FRONT_PRONTO=1
    break
  fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo "Erro: o Front-End encerrou inesperadamente ao iniciar." >&2
    exit 1
  fi
  sleep 0.25
done

if [[ "$FRONT_PRONTO" -ne 1 ]]; then
  echo "Erro: o Front-End não respondeu em http://127.0.0.1:$PORTA_FRONT." >&2
  exit 1
fi

URL_PAINEL="http://127.0.0.1:$PORTA_FRONT/"
echo "------------------------------------------------------------"
echo " Painel pronto em:  $URL_PAINEL"
echo " API local em:      http://127.0.0.1:$PORTA_API/api/saude"
echo "------------------------------------------------------------"
echo " Mantenha esta janela aberta enquanto usa o painel."
echo " Pressione Ctrl+C (ou feche esta janela) para encerrar tudo."
echo "============================================================"

if [[ "$ABRIR_NAVEGADOR" -eq 1 ]] && command -v open >/dev/null 2>&1; then
  open "$URL_PAINEL" >/dev/null 2>&1 || true
fi

wait "$FRONTEND_PID"
