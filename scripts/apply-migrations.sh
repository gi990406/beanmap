#!/usr/bin/env bash
set -Eeuo pipefail
export LC_ALL=C

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="${project_dir}/.env.production"
migrations_dir="${project_dir}/server/migrations"

die() {
  printf '[migrate] %s\n' "$*" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 || die 'Docker is required.'
[[ -f "${env_file}" ]] || die "Missing ${env_file}"
[[ -d "${migrations_dir}" ]] || die "Missing migration directory: ${migrations_dir}"

compose=(docker compose --env-file "${env_file}" -f "${project_dir}/docker-compose.prod.yml")
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait db
"${compose[@]}" exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"' <<'SQL'
CREATE TABLE IF NOT EXISTS beanmap_schema_migrations (
  migration_name VARCHAR(255) NOT NULL,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (migration_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
SQL

found_migration=false
for migration in "${migrations_dir}"/*.sql; do
  [[ -f "${migration}" ]] || continue
  found_migration=true
  migration_name="$(basename -- "${migration}")"
  [[ "${migration_name}" =~ ^[0-9]{8}-[a-z0-9-]+\.sql$ ]] || die "Invalid migration filename: ${migration_name}"
  [[ -s "${migration}" ]] || die "Migration is empty: ${migration_name}"

  query="SELECT COUNT(*) FROM beanmap_schema_migrations WHERE migration_name = '${migration_name}'"
  applied="$("${compose[@]}" exec -T db sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -N -B -uroot "$MYSQL_DATABASE" -e "$1"' \
    beanmap-migrate "${query}")"
  if [[ "${applied}" == "1" ]]; then
    printf '[migrate] Already applied: %s\n' "${migration_name}"
    continue
  fi
  [[ "${applied}" == "0" ]] || die "Could not read migration state for ${migration_name}"

  printf '[migrate] Applying %s...\n' "${migration_name}"
  "${compose[@]}" exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"' < "${migration}"
  insert="INSERT INTO beanmap_schema_migrations (migration_name) VALUES ('${migration_name}')"
  "${compose[@]}" exec -T db sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE" -e "$1"' \
    beanmap-migrate "${insert}"
done

if [[ "${found_migration}" == "false" ]]; then
  printf '[migrate] No SQL migrations found.\n'
fi
