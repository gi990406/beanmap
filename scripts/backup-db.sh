#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
backup_dir="${BACKUP_DIR:-${project_dir}/backups}"
retention_days="${BACKUP_RETENTION_DAYS:-14}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
temporary_file=""
backup_file=""

cleanup() {
  local exit_status=$?
  trap - EXIT
  if [[ -n "${temporary_file}" ]]; then rm -f -- "${temporary_file}" || true; fi
  exit "${exit_status}"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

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
temporary_file="$(mktemp "${backup_dir}/.beanmap-${timestamp}.XXXXXX")"
backup_file="${backup_dir}/beanmap-${timestamp}-${temporary_file##*.}.sql.gz"

docker compose --env-file "${project_dir}/.env.production" \
  -f "${project_dir}/docker-compose.prod.yml" \
  exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --single-transaction --routines --triggers --events -uroot "$MYSQL_DATABASE"' \
  | gzip -9 > "${temporary_file}"

gzip --test -- "${temporary_file}"
[[ -s "${temporary_file}" ]] || { printf 'Database backup is empty.\n' >&2; exit 1; }
mv -- "${temporary_file}" "${backup_file}"
temporary_file=""

find "${backup_dir}" -type f -name 'beanmap-*.sql.gz' -mmin "+$((retention_days * 1440))" -delete
printf 'Database backup created: %s\n' "${backup_file}"
