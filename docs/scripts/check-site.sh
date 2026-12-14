#!/usr/bin/env bash
set -euo pipefail

version="$(node -p "require('./package.json').devDependencies.playwright")"
docker run --rm --init --network none --shm-size=1gb --user "$(id -u):$(id -g)" -e HOME=/tmp \
  --mount "type=bind,source=$PWD,target=/docs" --workdir /docs \
  "mcr.microsoft.com/playwright:v${version}-noble" node scripts/check-site.ts "$@"
