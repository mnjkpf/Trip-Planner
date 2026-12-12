#!/usr/bin/env bash
# Готує свіжий Ubuntu-сервер (24.04, x86 або ARM) під Waylo: фаєрвол, swap,
# Docker, код, JWT-ключі й заготовка deploy/.env. Працює на AWS EC2, Oracle Cloud,
# Hetzner — будь-де з Ubuntu і sudo без пароля.
#
#   curl -fsSL https://raw.githubusercontent.com/mnjkpf/Trip-Planner/main/deploy/setup-server.sh | bash
#
# На AWS його сам запускає шаблон deploy/aws/waylo-ec2.yaml при першому старті.
# Повторний запуск безпечний: кожен крок перевіряє, чи його вже зроблено.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/mnjkpf/Trip-Planner.git}"
APP_DIR="${APP_DIR:-$HOME/waylo}"

log() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

if [ "$(id -u)" -eq 0 ]; then
  echo "Запусти від звичайного користувача (ubuntu), а не від root — скрипт сам викличе sudo."
  exit 1
fi

# На першому старті хмарного сервера apt часто ще зайнятий автооновленнями —
# чекаємо замок до 10 хвилин замість того, щоб одразу впасти.
APT=(sudo DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=600 -o Acquire::Retries=3 -y)

# ── 1. Фаєрвол ────────────────────────────────────────────────────────────────
# Образи Ubuntu в Oracle Cloud мають власні правила iptables, які відкидають усе,
# крім SSH (на AWS і Hetzner правил немає — тоді крок просто нічого не змінює).
# ufw не вмикаємо: Oracle прямо не радить, бо він ламає службові правила
# інстансу. Робимо це ДО встановлення Docker, щоб у збережені правила не
# потрапили його ланцюжки. Зовнішній фаєрвол (Security Group / Security List)
# налаштовується в консолі хмари окремо.
log "Фаєрвол: відкриваю порти 80 і 443"
"${APT[@]}" update
"${APT[@]}" install iptables-persistent
for port in 80 443; do
  if ! sudo iptables -C INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT 2>/dev/null; then
    sudo iptables -I INPUT 1 -p tcp -m state --state NEW --dport "$port" -j ACCEPT
  fi
done
sudo netfilter-persistent save

# ── 2. Swap ───────────────────────────────────────────────────────────────────
# 12 ГБ вистачає, але перший старт восьми JVM разом дає пік — swap його згладжує.
if ! swapon --show | grep -q .; then
  log "Swap: створюю 2 ГБ"
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

# ── 3. Docker ─────────────────────────────────────────────────────────────────
log "Docker, Compose, git"
"${APT[@]}" install docker.io docker-compose-v2 git openssl
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

# ── 4. Код ────────────────────────────────────────────────────────────────────
if [ -d "$APP_DIR/.git" ]; then
  log "Код: оновлюю $APP_DIR"
  git -C "$APP_DIR" pull --ff-only
else
  log "Код: клоную в $APP_DIR"
  git clone "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

# ── 5. Ключі для підпису JWT ──────────────────────────────────────────────────
# Генеруються на сервері й нікуди не комітяться (infra/keys/*.pem у .gitignore).
if [ ! -f infra/keys/jwt-private.pem ]; then
  log "JWT: генерую пару ключів"
  mkdir -p infra/keys
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out infra/keys/jwt-private.pem 2>/dev/null
  openssl rsa -pubout -in infra/keys/jwt-private.pem -out infra/keys/jwt-public.pem 2>/dev/null
fi

# ── 6. deploy/.env ────────────────────────────────────────────────────────────
if [ ! -f deploy/.env ]; then
  log "Конфіг: створюю deploy/.env з випадковим паролем Postgres"
  cp deploy/.env.example deploy/.env
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" deploy/.env
  chmod 600 deploy/.env
fi

IP="$(curl -fsS -m 5 https://ifconfig.me 2>/dev/null || echo '<IP сервера>')"
cat <<EOF

Готово. Що далі:

  1. Перелогінься (exit і знову ssh), щоб docker працював без sudo.
  2. Створи DNS-запис:   api.waylo.space   A   ${IP}
  3. Заповни конфіг:     nano ${APP_DIR}/deploy/.env
       API_DOMAIN, ACME_EMAIL і ключі провайдерів (GEOAPIFY_API_KEY, SERPAPI_API_KEY, GOOGLE_OAUTH_CLIENT_ID)
  4. Запусти стек:       bash ${APP_DIR}/deploy/up.sh

EOF
