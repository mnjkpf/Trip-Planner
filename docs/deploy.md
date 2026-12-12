# Деплой Waylo

Бекенд цілком живе на одній віртуалці як `docker compose`, фронт — на Vercel.
Такий поділ не випадковий: Kafka, Postgres і обʼєктне сховище потребують машини,
яка працює постійно, а статика чудово роздається з CDN безкоштовно.

Стеку потрібно ~6 ГБ памʼяті (див. `mem_limit` у компоузі): вісім JVM-сервісів
разом беруть ~3.2 ГБ, Kafka — 1 ГБ, Postgres — 768 МБ, решта по дрібному. Тож
сервер — щонайменше 8 ГБ. Образи мультиархітектурні (amd64 + arm64), тому
підходить будь-який Ubuntu-сервер: AWS, Oracle, Hetzner, Contabo.

Vercel, GHCR і Let's Encrypt безкоштовні; платиш лише за сервер і домен.

---

## 1. Сервер

### Варіант А: AWS EC2 на кредитах Free Tier

Новий акаунт AWS отримує до $200 кредитів (100 одразу + до 100 за навчальні
завдання в консолі). На **Free plan** з картки нічого не списують: план
закінчується через 6 місяців або коли скінчаться кредити, і тоді треба або
перейти на платний план, або переїхати (див. «Бекап»).

Скільки це коштує: `m7i-flex.large` (2 vCPU, 8 ГіБ — саме цей тип дозволений на
безкоштовному плані) у Стокгольмі ≈ $0.10/год ≈ $74/міс, плюс публічний IPv4
≈ $3.6 і диск 30 ГБ ≈ $3. Разом ≈ $80/міс, тобто $200 вистачає приблизно на
2.5 місяця. Зупинена машина за обчислення не платить (IP і диск — так).

**Регіон — Europe (Stockholm) `eu-north-1`**: найдешевший у Європі для цього
типу, Франкфурт приблизно на 13% дорожчий. Вибирається в правому верхньому куті
консолі, і все нижче робиться в ньому.

**1. Стек CloudFormation.** Шаблон [`deploy/aws/waylo-ec2.yaml`](../deploy/aws/waylo-ec2.yaml)
створює Security Group (22, 80, 443), машину з Ubuntu 24.04 і диском 30 ГБ та
статичний Elastic IP. При першому старті машина сама запускає
`deploy/setup-server.sh` (Docker, swap, код, JWT-ключі, `deploy/.env`).

**CloudFormation → Create stack → With new resources → Upload a template file**
→ вибери `deploy/aws/waylo-ec2.yaml` → назва стека `waylo` → параметри можна
лишити за замовчуванням → **Next → Next → Submit**. Через 2–3 хвилини статус
стане `CREATE_COMPLETE`; на вкладці **Outputs** — IP сервера й готовий DNS-запис.

`KeyName` потрібен лише тоді, коли хочеш заходити по ssh зі свого компʼютера
(створи пару в **EC2 → Key pairs**, тип `.pem`). Без нього заходиш з браузера.

**2. Підключення.** **EC2 → Instances → waylo → Connect → EC2 Instance Connect
→ Connect** — відкриється термінал у браузері під користувачем `ubuntu`.
З Windows по ssh: `ssh -i C:\шлях\до\ключа.pem ubuntu@<IP>`.

Налаштування після старту триває 3–5 хвилин; дочекайся слова «Готово»:

```bash
tail -f /var/log/cloud-init-output.log
```

Далі — розділи 2–4: DNS, `deploy/.env`, `up.sh`.

**3. Бюджет-алерт.** **Billing and Cost Management → Budgets → Create budget →
Customize (advanced) → Cost budget**, сума `90` USD на місяць, у **Advanced
options** зніми галочку **Credits** (інакше витрати, покриті кредитами,
рахуються як нуль і алерт ніколи не спрацює), пороги 50% і 80%, свій email.
Залишок кредитів видно в **Billing and Cost Management → Credits**.

**Видалення.** **CloudFormation → waylo → Delete** прибирає все разом із диском,
тож спершу зроби бекап.

### Варіант Б: Oracle Cloud Always Free

ARM-машина Ampere A1 на 2 ядра й 12 ГБ за $0, але реєстрація приймає лише
кредитні картки (дебетові з PIN — ні), а антифрод часто відхиляє заявки.

1. Реєстрація на [oracle.com/cloud/free](https://www.oracle.com/cloud/free/).
   **Home Region** змінити потім не можна, і ARM-машини створюються лише в ньому;
   у найпопулярніших регіонах (Франкфурт, Амстердам) вільних Ampere найменше.
2. **Compute → Instances → Create instance**: образ Canonical Ubuntu 24.04
   (aarch64), shape `VM.Standard.A1.Flex` на **2 OCPU і 12 GB**, нова VCN з
   публічною підмережею й публічним IPv4, свій SSH-ключ, диск 100 ГБ.
   `Out of capacity for shape` — спробуй інший availability domain або пізніше.
3. **Networking → Virtual Cloud Networks → VCN → Security → Default Security
   List → Add Ingress Rules**: TCP `80` і TCP `443` з `0.0.0.0/0`.
4. На сервері (`ssh ubuntu@<IP>`):

   ```bash
   curl -fsSL https://raw.githubusercontent.com/mnjkpf/Trip-Planner/main/deploy/setup-server.sh | bash
   ```

   Скрипт сам відкриє 80/443 ще й в iptables усередині Ubuntu (в образах Oracle
   вони закриті; ufw там не використовуємо — він ламає службові правила).

Always Free машину можуть забрати як «простоюючу», якщо за 7 днів **і**
процесор, **і** мережа, **і** памʼять завантажені менше ніж на 20%. Наш стек
тримає зайнятою приблизно половину памʼяті, тож під це правило не потрапляє.

### Варіант В: будь-який інший Ubuntu-сервер на 8 ГБ

Hetzner CX33, Contabo тощо: відкрий у панелі провайдера порти 80 і 443, зайди
по ssh під користувачем із sudo й запусти той самий
[`deploy/setup-server.sh`](../deploy/setup-server.sh), що й для Oracle.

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
`setup-server.sh` уже згенерував. Ключі провайдерів (`GEOAPIFY_API_KEY`, `SERPAPI_API_KEY`,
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
