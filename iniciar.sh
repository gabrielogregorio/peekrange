#!/usr/bin/env bash
# Sobe o Peekrange em http://127.0.0.1:8921
#   ./iniciar.sh              servidor de dev (abre no navegador que você quiser)
#   ./iniciar.sh --sem-limite servidor + Chrome com FPS destravado (sem vsync)
set -euo pipefail
cd "$(dirname "$0")"

PORTA=8921
URL="http://127.0.0.1:${PORTA}"

if [ ! -d node_modules ]; then
  echo "[1/3] instalando dependências..."
  npm install --no-audit --no-fund
fi

if ss -ltn | grep -q ":${PORTA} "; then
  echo "[2/3] porta ${PORTA} já está em uso; usando o servidor que já está de pé"
else
  echo "[2/3] subindo o servidor em ${URL}"
  npx vite --port "${PORTA}" --strictPort >/dev/null 2>&1 &
  for _ in $(seq 1 40); do
    if curl -s -o /dev/null "${URL}"; then
      break
    fi
    sleep 0.25
  done
fi

if [ "${1:-}" = "--sem-limite" ]; then
  echo "[3/3] abrindo o Chrome com FPS destravado (perfil próprio em .chrome-perfil)"
  google-chrome \
    --user-data-dir="$PWD/.chrome-perfil" \
    --disable-frame-rate-limit \
    --disable-gpu-vsync \
    --ignore-gpu-blocklist \
    --enable-gpu-rasterization \
    --app="${URL}" >/dev/null 2>&1 &
  echo "pronto. feche a janela do Chrome pra sair; o servidor segue em ${URL}"
else
  echo "[3/3] pronto: abra ${URL}"
fi
wait
