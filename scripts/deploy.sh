#!/usr/bin/env bash
set -Eeuo pipefail

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd -- "${project_dir}"

die() {
  printf '[deploy] %s\n' "$*" >&2
  exit 1
}

command -v git >/dev/null 2>&1 || die 'git is required.'
command -v docker >/dev/null 2>&1 || die 'Docker is required.'
[[ -f .env.production ]] || die "Missing ${project_dir}/.env.production"

branch="$(git branch --show-current)"
[[ "${branch}" == 'main' ]] || die "Deploy from the main branch (current: ${branch:-detached HEAD})."
if [[ -n "$(git status --porcelain --untracked-files=all)" ]]; then
  die 'The working tree is not clean. Commit or remove local changes before deploying.'
fi
git remote get-url origin >/dev/null 2>&1 || die 'Git remote "origin" is not configured.'

compose=(docker compose --env-file "${project_dir}/.env.production" -f "${project_dir}/docker-compose.prod.yml")
"${compose[@]}" config --quiet

printf '[deploy] Fetching origin/main...\n'
git fetch origin main
if ! git merge-base --is-ancestor HEAD FETCH_HEAD; then
  die 'Local main cannot be fast-forwarded to origin/main. Resolve the branch history before deploying.'
fi

printf '[deploy] Waiting for the database...\n'
"${compose[@]}" up -d --wait db

printf '[deploy] Creating a database backup...\n'
"${project_dir}/scripts/backup-db.sh"

printf '[deploy] Fast-forwarding main...\n'
git merge --ff-only FETCH_HEAD

printf '[deploy] Applying idempotent schema definitions...\n'
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait db
"${compose[@]}" exec -T db sh -c \
  'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' \
  < "${project_dir}/server/schema.sql"

printf '[deploy] Building and starting services...\n'
"${compose[@]}" up -d --build --wait
"${compose[@]}" ps

printf '[deploy] Deployed commit %s\n' "$(git rev-parse --short HEAD)"
printf '[deploy] Check https://<DOMAIN>/api/health for {\"status\":\"ok\"}.\n'
