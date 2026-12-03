#!/usr/bin/env bash
set -euo pipefail
umask 077

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
backup_dir="${BACKUP_DIR:-${project_dir}/backups}"
retention_days="${BACKUP_RETENTION_DAYS:-14}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_file="${backup_dir}/beanmap-${timestamp}.sql.gz"

if [[ ! "${retention_days}" =~ ^[0-9]+$ ]]; then
  printf 'BACKUP_RETENTION_DAYS must be a whole number.\n' >&2
  exit 2
fi
if (( retention_days < 1 )); then
  printf 'BACKUP_RETENTION_DAYS must be at least 1.\n' >&2
  exit 2
fi

if [[ ! -f "${project_dir}/.env.production" ]]; then
  printf 'Missing %s/.env.production\n' "${project_dir}" >&2
  exit 2
fi

mkdir -p -- "${backup_dir}"
chmod 700 -- "${backup_dir}"
trap 'rm -f -- "${backup_file}"' ERR
docker compose --env-file "${project_dir}/.env.production" \
  -f "${project_dir}/docker-compose.prod.yml" \
  exec -T db sh -c 'exec mysqldump --single-transaction --routines --triggers --events -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip -9 > "${backup_file}"

trap - ERR
find "${backup_dir}" -type f -name 'beanmap-*.sql.gz' -mmin "+$((retention_days * 1440))" -delete
printf 'Database backup created: %s\n' "${backup_file}"
