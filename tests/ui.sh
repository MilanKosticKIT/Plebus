#!/bin/sh
# Browser test of the built image (tests/ui.mjs): iPhone 17 Pro Max in WebKit, 1080p in
# Chromium. Starts the image and a Playwright container side by side on the Docker daemon;
# in the pipeline that is the NUC's own (the runner binds its socket), locally yours.
#
#   APP_IMAGE=plebus:local sh tests/ui.sh      screenshots end up in ui-shots/
#
# In the pipeline (k3s, no Docker daemon) the image already runs as a service of the
# job and the job itself is the Playwright image: UI_BASE_URL=<app url> sh tests/ui.sh.

set -eu

# Playwright's image and the npm package must have the same version.
PW_VERSION=1.50.0

if [ -n "${UI_BASE_URL:-}" ]; then
  i=0
  until node -e "fetch('$UI_BASE_URL/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; do
    i=$((i + 1))
    if [ "$i" -gt 120 ]; then echo "app did not start at $UI_BASE_URL"; exit 1; fi
    sleep 0.5
  done
  work="$(mktemp -d)"
  cp tests/ui.mjs "$work/ui.mjs"
  (cd "$work" && NPM_CONFIG_UPDATE_NOTIFIER=false npm install --no-save --no-audit --no-fund --loglevel=error "playwright@$PW_VERSION")
  rm -rf ui-shots
  BASE_URL="$UI_BASE_URL" SHOTS_DIR="$PWD/ui-shots" node "$work/ui.mjs"
  exit
fi

: "${APP_IMAGE:?}"
PW_IMAGE="mcr.microsoft.com/playwright:v$PW_VERSION-noble"
app="plebus-ui-${CI_JOB_ID:-$$}"

# shellcheck disable=SC2317  # called by the trap
cleanup() { docker rm -fv "$app" "$app-pw" >/dev/null 2>&1 || true; }
trap cleanup EXIT

# The app as it runs on the NUC: read-only, saves in its (anonymous) /data volume.
docker run -d --name "$app" --read-only --tmpfs /tmp "$APP_IMAGE" >/dev/null
# Ask the health endpoint directly: Docker's own healthcheck only runs every 15 s.
i=0
until docker exec "$app" node -e "fetch('http://127.0.0.1:8080/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then docker logs "$app"; echo "app did not start"; exit 1; fi
  sleep 0.5
done

# The browsers share the app's network, so the app is at 127.0.0.1:8080. The test file
# goes in with docker cp: a job container's paths are not the host's.
docker create --name "$app-pw" --network "container:$app" --shm-size 256m --cpus 2 --cpu-shares 512 \
  -w /tmp -e BASE_URL=http://127.0.0.1:8080 -e SHOTS_DIR=/tmp/shots -e NPM_CONFIG_UPDATE_NOTIFIER=false \
  "$PW_IMAGE" sh -c "npm install --no-save --no-audit --no-fund --loglevel=error playwright@$PW_VERSION && node ui.mjs" >/dev/null
docker cp tests/ui.mjs "$app-pw:/tmp/ui.mjs"

status=0
docker start -a "$app-pw" || status=$?
rm -rf ui-shots
docker cp "$app-pw:/tmp/shots" ui-shots >/dev/null 2>&1 || true
exit "$status"
