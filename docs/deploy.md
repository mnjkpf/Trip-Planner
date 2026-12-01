# Деплой Waylo

Бекенд цілком живе на одній віртуалці як `docker compose`, фронт — на Vercel.
Такий поділ не випадковий: Kafka, Postgres і обʼєктне сховище потребують машини,
яка працює постійно, а статика чудово роздається з CDN безкоштовно.

Основний варіант — **Oracle Cloud Always Free**: ARM-машина Ampere A1 на
2 ядра й 12 ГБ за $0. Vercel, GHCR і Let's Encrypt теж безкоштовні; платиш лише
за домен. Образи мультиархітектурні (amd64 + arm64), тож той самий стек без змін
піде й на будь-який x86-сервер на 8 ГБ (Hetzner CX33, Contabo Cloud VPS S тощо).

Памʼять розподілена так (див. `mem_limit` у компоузі): вісім JVM-сервісів разом
беруть ~3.2 ГБ, Kafka — 1 ГБ, Postgres — 768 МБ, решта по дрібному. Разом
близько 5.75 ГБ — на 12 ГБ лишається великий запас.

---

## 1. Сервер в Oracle Cloud

### Акаунт

Реєстрація на [oracle.com/cloud/free](https://www.oracle.com/cloud/free/).
Знадобиться банківська картка — лише для перевірки, за Always Free не списують.

**Уважно вибери Home Region** — змінити його потім не можна, а Always Free
ARM-машини створюються тільки в ньому. У найпопулярніших регіонах (Франкфурт,
Амстердам) вільних Ampere буває найменше, тож є сенс узяти сусідній, менш
завантажений європейський регіон.

### Інстанс

**Compute → Instances → Create instance**:

| Поле | Значення |
|---|---|
| Image | Canonical Ubuntu 24.04 (aarch64) |
| Shape | Ampere → `VM.Standard.A1.Flex`, **2 OCPU, 12 GB** |
| Networking | нова VCN з публічною підмережею, **Assign a public IPv4 address** |
| SSH keys | свій публічний ключ (або завантаж згенерований) |
| Boot volume | 100 ГБ (безкоштовно до 200 ГБ на всі диски разом) |

Помилка `Out of capacity for shape VM.Standard.A1.Flex` означає, що в цьому
availability domain зараз немає вільних машин — спробуй інший AD або повтори
пізніше.

### Порти 80 і 443

Ззовні за замовчуванням відкритий лише SSH. **Networking → Virtual Cloud
Networks → твоя VCN → Security → Default Security List → Add Ingress Rules**,
два правила:

| Source CIDR | IP Protocol | Destination Port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

Другий шар — iptables усередині самої Ubuntu; його відкриває скрипт нижче.

### Налаштування

```bash
ssh ubuntu@<IP сервера>
curl -fsSL https://raw.githubusercontent.com/mnjkpf/Trip-Planner/main/deploy/oracle-setup.sh | bash
```

[`deploy/oracle-setup.sh`](../deploy/oracle-setup.sh) відкриває 80/443 в
iptables (ufw в Oracle не використовуємо — він ламає службові правила інстансу),
додає 2 ГБ swap, ставить Docker, клонує репозиторій у `~/waylo`, генерує
JWT-ключі й створює `deploy/.env` з випадковим паролем Postgres. Повторний
запуск безпечний. Після нього перелогінься, щоб docker працював без sudo.

### Щоб Oracle не забрав машину

Always Free інстанс можуть забрати як «простоюючий», якщо за 7 днів **і**
процесор, **і** мережа, **і** памʼять завантажені менше ніж на 20%. Наш стек
тримає зайнятою приблизно половину памʼяті, тож під це правило не потрапляє.

## 2. Домен

Потрібен один A-запис:

```
api.waylo.space   A   <IP сервера>
```

**Зроби це до першого запуску.** Caddy отримує сертифікат Let's Encrypt у момент
старту, і якщо домен ще не резолвиться — отримає помилку й піде на повтор.

## 3. Секрети

```bash
nano ~/waylo/deploy/.env
```

Обовʼязково: `API_DOMAIN` (`api.waylo.space`) і `ACME_EMAIL`. Пароль Postgres
скрипт уже згенерував. Ключі провайдерів (`GEOAPIFY_API_KEY`, `SERPAPI_API_KEY`,
`GOOGLE_OAUTH_CLIENT_ID`) — без них відповідна фіча просто вимикається.

## 4. Запуск

```bash
bash ~/waylo/deploy/up.sh
```

[`deploy/up.sh`](../deploy/up.sh) підтягує код, збирає образ Postgres + PostGIS
(офіційний `postgis/postgis` існує лише під amd64, тому він збирається на самому
сервері з `infra/postgres/Dockerfile`), завантажує образи сервісів із GHCR і
робить `up -d`. Сервісні образи збирає GitHub Actions під amd64 і arm64 — сервер
Maven не запускає.

Перший старт триває кілька хвилин: Postgres створює чотири бази, Flyway накочує
міграції, сервіси чекають одне на одного за healthcheck. Перевірка:

```bash
curl https://api.waylo.space/actuator/health
```

Якщо пакети в GHCR приватні, спершу `docker login ghcr.io` з токеном, у якого є
право `read:packages`. Простіше зробити їх публічними — у налаштуваннях пакета
на GitHub.

## 5. Фронт на Vercel

1. Імпортуй репозиторій, **Root Directory** постав `frontend/web`.
2. У `frontend/web/vercel.json` rewrite `/api/*` веде на `https://api.waylo.space`
   — якщо домен інший, заміни й закоміть.
3. Додай змінні оточення проєкту: `GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_MAP_ID`,
   `GOOGLE_OAUTH_CLIENT_ID`.

Збирання саме викличе `scripts/write-env.mjs` — той згенерує `environment.ts`,
якого в репозиторії немає навмисно (у ньому ключ Maps).

Запити `/api/*` Vercel проксує на домен сервера своїм rewrite. Завдяки цьому у
фронті лишаються відносні шляхи, у коді не змінюється жодного рядка, і не
виникає CORS — для браузера все одне походження. Під час переїзду на новий
сервер достатньо змінити A-запис — Vercel чіпати не треба.

## 6. Google OAuth

У Google Cloud Console → Credentials додай до **Authorized JavaScript origins**
адресу з Vercel (`https://твій-проєкт.vercel.app` і власний домен, якщо він є).
Без цього кнопка входу через Google віддасть 403, а звичайний вхід працюватиме.

## 7. Оновлення

Пуш у `main` збирає нові образи (workflow **Release**). Коли він зелений, на
сервері:

```bash
bash ~/waylo/deploy/up.sh
```

Відкотитись на конкретну версію: постав у `deploy/.env` `WAYLO_TAG=sha-abc1234`
(теги видно на сторінці пакета в GHCR) і повтори `up.sh`.

## Спостережуваність

Grafana LGTM вимкнена за замовчуванням — вона просить ще близько двох гігабайтів
(на Oracle їх вистачає). Якщо треба подивитись трейси:

```bash
cd ~/waylo
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env --profile obs up -d
```

І прибрати `OTEL_SDK_DISABLED: "true"` у сервісів, трейси яких цікавлять.

## Бекап

Усе важливе — у двох томах: `waylo_pgdata` (бази) і `waylo_objectsdata` (фото).

```bash
docker run --rm -v waylo_pgdata:/data -v $PWD:/backup alpine \
  tar czf /backup/pgdata-$(date +%F).tar.gz -C /data .
```

Безкоштовно сховати копію поза сервером можна в Oracle Object Storage
(Always Free дає 20 ГБ) або просто забрати `scp`-ом собі.
