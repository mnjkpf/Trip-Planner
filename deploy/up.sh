#!/usr/bin/env bash
# Запускає або оновлює прод-стек: свіжий код, нові образи з GHCR, up -d.
# Той самий скрипт і для першого запуску, і для кожного оновлення.
#
#   bash ~/waylo/deploy/up.sh
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE=deploy/.env
COMPOSE=(docker compose -f deploy/docker-compose.prod.yml --env-file "$ENV_FILE")

if [ ! -f "$ENV_FILE" ]; then
  echo "Немає $ENV_FILE — спершу запусти deploy/oracle-setup.sh або скопіюй deploy/.env.example."
  exit 1
fi
if grep -qE '^API_DOMAIN=(api\.example\.com)?$' "$ENV_FILE" || grep -qE '^POSTGRES_PASSWORD=$' "$ENV_FILE"; then
  echo "Заповни в $ENV_FILE щонайменше API_DOMAIN, ACME_EMAIL і POSTGRES_PASSWORD."
  exit 1
fi

echo "==> Код"
git pull --ff-only

echo "==> Postgres + PostGIS (збирається тут, під архітектуру сервера)"
"${COMPOSE[@]}" build postgres

echo "==> Образи сервісів з GHCR"
if ! "${COMPOSE[@]}" pull --ignore-buildable; then
  cat <<EOF

Не вдалося завантажити образи. Найчастіші причини:
  • «no matching manifest for linux/$(dpkg --print-architecture)» — образ не зібраний під цю
    архітектуру: дочекайся зеленого Release в GitHub Actions після пушу в main;
  • «denied» / «unauthorized» — пакети в GHCR приватні: зроби їх публічними
    або виконай docker login ghcr.io з токеном, що має read:packages.
EOF
  exit 1
fi

echo "==> Запуск"
"${COMPOSE[@]}" up -d --remove-orphans
"${COMPOSE[@]}" ps

DOMAIN="$(grep -E '^API_DOMAIN=' "$ENV_FILE" | cut -d= -f2)"
echo
echo "Перший старт триває кілька хвилин. Перевірка: curl https://${DOMAIN}/actuator/health"
