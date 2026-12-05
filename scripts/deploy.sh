#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${BEANMAP_DEPLOY_SNAPSHOT:-}" != 1 ]]; then
  script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
  project_dir="$(cd -- "${script_dir}/.." && pwd)"
  snapshot="$(mktemp "${TMPDIR:-/tmp}/beanmap-deploy.XXXXXXXX")"
  trap 'rm -f -- "${snapshot}"' EXIT
  cp "${script_dir}/$(basename -- "${BASH_SOURCE[0]}")" "${snapshot}"
  chmod 700 "${snapshot}"
  BEANMAP_DEPLOY_SNAPSHOT=1 BEANMAP_DEPLOY_PROJECT_DIR="${project_dir}" bash "${snapshot}" "$@"
  exit $?
fi

project_dir="${BEANMAP_DEPLOY_PROJECT_DIR:?Missing deployment project directory}"
cd -- "${project_dir}"

die() {
  printf '[deploy] %s\n' "$*" >&2
  exit 1
}

command -v git >/dev/null 2>&1 || die 'git is required.'
command -v docker >/dev/null 2>&1 || die 'Docker is required.'
[[ -f .env.production ]] || die "Missing ${project_dir}/.env.production"

branch="$(git branch --show-current)"
[[ "${branch}" == main ]] || die "Deploy from the main branch (current: ${branch:-detached HEAD})."
if [[ -n "$(git status --porcelain --untracked-files=all)" ]]; then
  die 'The working tree is not clean. Commit or remove local changes before deploying.'
fi
git remote get-url origin >/dev/null 2>&1 || die 'Git remote "origin" is not configured.'

compose=(docker compose --env-file "${project_dir}/.env.production" -f "${project_dir}/docker-compose.prod.yml")
"${compose[@]}" config --quiet

previous_commit="$(git rev-parse HEAD)"
target_commit=""
backup_file=""
services_stopped=false
database_change_started=false
traffic_may_have_resumed=false
deployment_succeeded=false
previous_services=""
was_api=false
was_web=false
was_caddy=false

rollback_on_exit() {
  local exit_status=$?
  trap - EXIT
  local current_commit
  current_commit="$(git rev-parse HEAD 2>/dev/null)"
  if [[ "${exit_status}" -eq 0 || "${deployment_succeeded}" == true ]] \
    || [[ "${current_commit}" == "${previous_commit}" && "${services_stopped}" != true && "${database_change_started}" != true ]]; then
    exit "${exit_status}"
  fi

  printf '[deploy] Deployment failed; rolling back to %s...\n' "${previous_commit:0:12}" >&2
  set +e
  local database_rollback_ok=true

  if [[ "${services_stopped}" == true ]]; then
    "${compose[@]}" stop --timeout 30 caddy api web >/dev/null 2>&1
    if [[ "${database_change_started}" == true && "${traffic_may_have_resumed}" != true ]]; then
      if [[ -n "${backup_file}" && -s "${backup_file}" ]]; then
        if ! RESTORE_CONFIRM=RESTORE bash "${project_dir}/scripts/restore-db.sh" "${backup_file}"; then
          database_rollback_ok=false
          printf '[deploy] Database rollback failed; services will remain stopped.\n' >&2
        fi
      else
        database_rollback_ok=false
        printf '[deploy] No valid pre-migration backup is available; services will remain stopped.\n' >&2
      fi
    elif [[ "${database_change_started}" == true && "${traffic_may_have_resumed}" == true ]]; then
      printf '[deploy] Keeping the additive database migrations because ingress may have accepted writes.\n' >&2
    fi
  fi

  local code_rollback_ok=false
  if [[ -n "${target_commit}" && "$(git rev-parse HEAD 2>/dev/null)" == "${target_commit}" ]]; then
    if git reset --hard "${previous_commit}"; then
      code_rollback_ok=true
    fi
  else
    printf '[deploy] HEAD changed during rollback; refusing to reset an unexpected commit.\n' >&2
  fi

  if [[ "${services_stopped}" == true && "${database_rollback_ok}" == true && "${code_rollback_ok}" == true ]]; then
    if [[ "${was_api}" == true || "${was_web}" == true ]]; then
      "${compose[@]}" up -d --build --wait api web
    fi
    if [[ "${was_caddy}" == true ]]; then
      "${compose[@]}" up -d --wait caddy
    fi
  fi

  exit "${exit_status}"
}
trap rollback_on_exit EXIT

previous_services="$("${compose[@]}" ps --status running --services)"
if grep -Fxq api <<< "${previous_services}"; then was_api=true; fi
if grep -Fxq web <<< "${previous_services}"; then was_web=true; fi
if grep -Fxq caddy <<< "${previous_services}"; then was_caddy=true; fi

printf '[deploy] Fetching origin/main...\n'
git fetch origin main
target_commit="$(git rev-parse FETCH_HEAD)"
if ! git merge-base --is-ancestor HEAD "${target_commit}"; then
  die 'Local main cannot be fast-forwarded to origin/main. Resolve the branch history before deploying.'
fi

printf '[deploy] Fast-forwarding main...\n'
git merge --ff-only "${target_commit}"
"${compose[@]}" config --quiet

printf '[deploy] Building API and web images...\n'
"${compose[@]}" build api web

printf '[deploy] Waiting for the database...\n'
"${compose[@]}" up -d --wait db

printf '[deploy] Stopping public traffic and the API...\n'
services_stopped=true
if [[ "${was_caddy}" == true ]]; then "${compose[@]}" stop --timeout 30 caddy; fi
if [[ "${was_api}" == true ]]; then "${compose[@]}" stop --timeout 30 api; fi

printf '[deploy] Creating a database backup...\n'
backup_output="$("${project_dir}/scripts/backup-db.sh")"
printf '%s\n' "${backup_output}"
backup_file="$(printf '%s\n' "${backup_output}" | sed -n 's/^Database backup created: //p' | tail -n 1)"
[[ -n "${backup_file}" && -s "${backup_file}" ]] || die 'Could not locate the database backup.'

printf '[deploy] Applying idempotent schema definitions...\n'
database_change_started=true
"${compose[@]}" exec -T db sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$MYSQL_DATABASE"' \
  < "${project_dir}/server/schema.sql"

printf '[deploy] Applying versioned SQL migrations...\n'
bash "${project_dir}/scripts/apply-migrations.sh"

printf '[deploy] Starting and checking API and web...\n'
"${compose[@]}" up -d --build --wait api web

printf '[deploy] Starting and checking Caddy...\n'
traffic_may_have_resumed=true
"${compose[@]}" up -d --wait caddy
"${compose[@]}" ps

deployment_succeeded=true
printf '[deploy] Deployed commit %s\n' "$(git rev-parse --short HEAD)"
printf '[deploy] Check https://<DOMAIN>/api/health for {\"status\":\"ok\"}.\n'
