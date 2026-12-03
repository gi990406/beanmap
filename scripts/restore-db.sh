#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
backup_file="${1:-}"

if [[ -z "${backup_file}" || ! -f "${backup_file}" ]]; then
  printf 'Usage: %s path/to/beanmap-backup.sql.gz\n' "$0" >&2
  exit 2
fi

if [[ "${backup_file}" != *.sql.gz ]]; then
  printf 'Expected a .sql.gz database backup.\n' >&2
  exit 2
fi

if [[ ! -f "${project_dir}/.env.production" ]]; then
  printf 'Missing %s/.env.production\n' "${project_dir}" >&2
  exit 2
fi

if ! gzip --test -- "${backup_file}"; then
  printf 'Backup archive is damaged or incomplete.\n' >&2
  exit 2
fi

printf 'This will replace database tables with the selected backup. Type RESTORE to continue: '
read -r confirmation
if [[ "${confirmation}" != "RESTORE" ]]; then
  printf 'Restore cancelled.\n'
  exit 1
fi

gzip --decompress --stdout -- "${backup_file}" \
  | docker compose --env-file "${project_dir}/.env.production" \
    -f "${project_dir}/docker-compose.prod.yml" \
    exec -T db sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'

printf 'Database restore completed from %s\n' "${backup_file}"
