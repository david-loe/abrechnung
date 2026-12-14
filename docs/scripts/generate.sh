#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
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
"${compose[@]}" up -d --wait --wait-timeout 120 backend frontend
# Login links stay in the pipe, never in the browser's recording or a file.
"${compose[@]}" exec -T backend node --input-type=module - processes/*.yaml < scripts/fixtures/seed.mjs |
  "${compose[@]}" run --rm --no-deps -T browser
