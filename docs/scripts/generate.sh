#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --no-video ) ]]; then
  echo "Usage: npm run generate [-- --no-video]" >&2
  exit 2
fi
npm run validate
export DOCS_DIR="$PWD" DOCS_UID="$(id -u)" DOCS_GID="$(id -g)"
export PLAYWRIGHT_VERSION="$(node -p "require('./package.json').devDependencies.playwright")"
if [[ -z "${DOCS_BACKEND_IMAGE:-}" || -z "${DOCS_FRONTEND_IMAGE:-}" ]]; then
  export DOCS_BACKEND_IMAGE=abrechnung-docs-backend:local DOCS_FRONTEND_IMAGE=abrechnung-docs-frontend:local
  docker build -f ../backend/Dockerfile.production -t "$DOCS_BACKEND_IMAGE" ..
  docker build -f ../frontend/Dockerfile.production -t "$DOCS_FRONTEND_IMAGE" ..
fi

work="$(mktemp -d)"
cp ../deploy-compose.yml "$work/deploy-compose.yml"
cat > "$work/.env" <<ENV
NODE_ENV=production
VITE_FRONTEND_URL=http://127.0.0.1:8080
VITE_BACKEND_URL=http://127.0.0.1:8000
FRONTEND_PORT=8080
BACKEND_PORT=8000
MONGO_URL=mongodb://db:27017/abrechnung-docs
REDIS_URL=redis://redis:6379
COOKIE_SECRET=$(openssl rand -hex 32)
MAGIC_LOGIN_SECRET=$(openssl rand -hex 64)
LOG_LEVEL=WARN
ENV
compose=(docker compose --env-file "$work/.env" -p "docs-$(openssl rand -hex 8)" -f "$work/deploy-compose.yml" -f compose.yml)
cleanup() {
  "${compose[@]}" down --volumes
  rm -rf "$work"
}
trap cleanup EXIT
# Pull the large browser image alongside MongoDB and Redis before creating login links.
"${compose[@]}" pull --policy missing db redis browser
fixtures="$(node --input-type=module -e '
  import { readProcesses, roles } from "./scripts/schema.ts"
  console.log(JSON.stringify(readProcesses().map(({ id, fixture }) => ({ id, fixture, permission: roles[fixture] }))))
')"
# Both browsers create the same example users and project identifiers.
for browser in firefox chromium; do
  "${compose[@]}" up -d --wait --wait-timeout 120 backend frontend
  # Login links stay in the pipe, never in the browser's recording or a file.
  "${compose[@]}" exec -T backend node --input-type=module - "$fixtures" < scripts/fixtures/seed.mjs |
    "${compose[@]}" run --rm --no-deps -T browser node scripts/runner.ts "$browser" "$@"
  if [[ "$browser" == firefox ]]; then "${compose[@]}" down --volumes; fi
done
