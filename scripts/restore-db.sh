#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
backup_file="${1:-}"

die() {
  printf '[restore] %s\n' "$*" >&2
  exit 1
}

validate_archive() {
  local archive="$1"
  local byte_count
  if [[ ! -f "${archive}" || "${archive}" != *.sql.gz ]]; then
    printf '[restore] Expected an existing .sql.gz database backup: %s\n' "${archive}" >&2
    return 1
  fi
  if ! gzip --test -- "${archive}"; then
    printf '[restore] Backup archive is damaged or incomplete: %s\n' "${archive}" >&2
    return 1
  fi
  if ! byte_count="$(gzip --decompress --stdout -- "${archive}" | wc -c | tr -d '[:space:]')"; then
    printf '[restore] Could not read backup contents: %s\n' "${archive}" >&2
    return 1
  fi
  if [[ ! "${byte_count}" =~ ^[1-9][0-9]*$ ]]; then
    printf '[restore] Backup contains no SQL data: %s\n' "${archive}" >&2
    return 1
  fi
}

[[ -n "${backup_file}" ]] || die "Usage: $0 path/to/beanmap-backup.sql.gz"
validate_archive "${backup_file}" || die 'Backup validation failed.'
[[ -f "${project_dir}/.env.production" ]] || die "Missing ${project_dir}/.env.production"
command -v docker >/dev/null 2>&1 || die 'Docker is required.'
command -v gzip >/dev/null 2>&1 || die 'gzip is required.'

if [[ "${RESTORE_CONFIRM:-}" != RESTORE ]]; then
  printf 'This replaces all database tables with the selected backup. Type RESTORE to continue: '
  read -r confirmation
  [[ "${confirmation}" == RESTORE ]] || die 'Restore cancelled.'
fi

compose=(docker compose --env-file "${project_dir}/.env.production" -f "${project_dir}/docker-compose.prod.yml")
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait db

running_services="$("${compose[@]}" ps --status running --services)"
was_api=false
was_web=false
was_caddy=false
if grep -Fxq api <<< "${running_services}"; then was_api=true; fi
if grep -Fxq web <<< "${running_services}"; then was_web=true; fi
if grep -Fxq caddy <<< "${running_services}"; then was_caddy=true; fi

services_stopped=false
restore_started=false
restore_complete=false
pre_restore_backup=""

stop_api_and_ingress() {
  if [[ "${was_caddy}" == true ]]; then "${compose[@]}" stop --timeout 30 caddy; fi
  if [[ "${was_api}" == true ]]; then "${compose[@]}" stop --timeout 30 api; fi
  if [[ "${was_web}" == true ]]; then "${compose[@]}" stop --timeout 30 web; fi
}

start_previous_services() {
  if [[ "${was_api}" == true ]]; then "${compose[@]}" up -d --wait api || return 1; fi
  if [[ "${was_web}" == true ]]; then "${compose[@]}" up -d --wait web || return 1; fi
  if [[ "${was_caddy}" == true ]]; then "${compose[@]}" up -d --wait caddy || return 1; fi
}

restore_archive() {
  local archive="$1"
  local table_rows
  table_rows="$("${compose[@]}" exec -T db sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -N -B -uroot "$MYSQL_DATABASE" -e "SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME"')"

  {
    printf 'SET FOREIGN_KEY_CHECKS=0;\n'
    while IFS=$'\t' read -r table_name table_type; do
      [[ -n "${table_name}" ]] || continue
      case "${table_type}" in
        VIEW) object_type=VIEW ;;
        'BASE TABLE') object_type=TABLE ;;
        *) continue ;;
      esac
      escaped_name="$(printf '%s' "${table_name}" | sed 's/`/``/g')"
      printf 'DROP %s IF EXISTS `%s`;\n' "${object_type}" "${escaped_name}"
    done <<< "${table_rows}"
    printf 'SET FOREIGN_KEY_CHECKS=1;\n'
    gzip --decompress --stdout -- "${archive}"
  } | "${compose[@]}" exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"'
}

cleanup_restore() {
  local exit_status=$?
  trap - EXIT
  if [[ "${services_stopped}" != true || "${restore_complete}" == true ]]; then
    exit "${exit_status}"
  fi

  printf '[restore] Restore did not complete; returning to the safety state...\n' >&2
  set +e
  stop_api_and_ingress >/dev/null 2>&1
  local database_safe=true
  if [[ "${restore_started}" == true ]]; then
    if [[ -n "${pre_restore_backup}" && -s "${pre_restore_backup}" ]] \
      && restore_archive "${pre_restore_backup}"; then
      printf '[restore] Pre-restore database backup reapplied.\n' >&2
    else
      database_safe=false
      printf '[restore] Safety database rollback failed; API and ingress remain stopped.\n' >&2
    fi
  fi
  if [[ "${database_safe}" == true ]] && ! start_previous_services; then
    printf '[restore] Previous services could not restart; API and ingress may need manual recovery.\n' >&2
  fi
  exit "${exit_status}"
}
trap cleanup_restore EXIT

services_stopped=true
stop_api_and_ingress

printf '[restore] Creating a safety backup before replacing the database...\n'
backup_dir="${BACKUP_DIR:-${project_dir}/backups}"
safety_dir="${backup_dir}/restore-safety"
mkdir -p -- "${safety_dir}"
chmod 700 -- "${backup_dir}" "${safety_dir}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
pre_restore_backup="${safety_dir}/beanmap-pre-restore-${timestamp}.sql.gz"
if ! "${compose[@]}" exec -T db sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump --single-transaction --routines --triggers --events -uroot "$MYSQL_DATABASE"' \
  | gzip -9 > "${pre_restore_backup}"; then
  die 'Could not create the safety backup; the database was not changed.'
fi
chmod 600 -- "${pre_restore_backup}"
validate_archive "${pre_restore_backup}" || die 'Safety backup validation failed; the database was not changed.'

printf '[restore] Replacing database tables from %s...\n' "${backup_file}"
restore_started=true
restore_archive "${backup_file}"
start_previous_services
restore_complete=true

printf '[restore] Database restored from %s\n' "${backup_file}"
printf '[restore] Safety backup retained at %s\n' "${pre_restore_backup}"
