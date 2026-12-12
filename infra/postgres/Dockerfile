# Postgres 17 + PostGIS під будь-яку архітектуру.
#
# Офіційний postgis/postgis публікують лише під amd64, а прод-сервер (Oracle
# Cloud Always Free, Ampere A1) — arm64. Базовий postgres:17 уже підключає
# apt.postgresql.org, тож PostGIS ставиться звідти так само, як це робить
# сам postgis/postgis. Збирається прямо на сервері, нативно, за хвилину.
#
# Розширення postgis і pg_trgm створює init-databases.sh (і міграція place-service).
FROM postgres:17-bookworm

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      postgresql-17-postgis-3 \
      postgresql-17-postgis-3-scripts \
 && rm -rf /var/lib/apt/lists/*
