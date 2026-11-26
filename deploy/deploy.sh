#!/bin/sh
# Roll plebus forward on the NUC, from the image the pipeline has pushed. The
# deploy job runs this; it works by hand from a checkout too, given the same
# variables.
#
#   APP_IMAGE    the image to run, e.g. $CI_REGISTRY_IMAGE:<sha>
#   DEPLOY_ROOT    host directory for data, backups and deploy log (/srv/plebus)
#   KEEP_BACKUPS   pre-deploy snapshots kept                          (20)
#   KUMA_NOTIFY    Uptime Kuma notifications for the monitor, [] or ["notify"]
#
# Host paths are touched through a throwaway container: the job container's
# filesystem is not the host's, `docker run -v` reaches the real one.

# The on_host snippets are single-quoted on purpose: they expand inside busybox.
# shellcheck disable=SC2016

set -eu

: "${APP_IMAGE:?}"
DEPLOY_ROOT="${DEPLOY_ROOT:-/srv/plebus}"
KEEP_BACKUPS="${KEEP_BACKUPS:-20}"
KUMA_NOTIFY="${KUMA_NOTIFY:-[]}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
LINE=""
export APP_IMAGE DEPLOY_ROOT KUMA_NOTIFY STAMP LINE

project=plebus-ci
compose() { docker compose -p "$project" -f compose.deploy.yml "$@"; }

# Values reach the snippet through the environment, so a commit title with a quote
# in it cannot break the command.
on_host() {
  docker run --rm -v "$DEPLOY_ROOT:/d" -e STAMP -e LINE -e KEEP="$KEEP_BACKUPS" \
    busybox:1.37 sh -c "$1"
}

echo "--> $project"
echo "    image $APP_IMAGE"
echo "    data  $DEPLOY_ROOT/data"

# 1. Directories, owned by the container's user (1000).
on_host 'mkdir -p /d/data /d/backups && chown 1000:1000 /d/data /d/backups && chmod 700 /d/data /d/backups'

# 2. Snapshot the saves before the new version touches them: current.json (the
#    running game) and saves/*.json. A new version may read them differently.
on_host '
  if [ -n "$(ls -A /d/data 2>/dev/null)" ]; then
    out="/d/backups/data-$STAMP.tar.gz"
    tar czf "$out" -C /d data
    echo "--> snapshot $out ($(du -h "$out" | cut -f1))"
  fi
  ls -1t /d/backups/*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f
'

# 3. Pull, then replace. --wait returns once the healthcheck passes.
compose pull --quiet
if ! compose up -d --remove-orphans --wait --wait-timeout 120; then
  echo "--> $project did not come up"
  compose ps -a
  compose logs --tail 60
  exit 1
fi

# 4. Record what shipped.
LINE="$(date -u +%Y-%m-%dT%H:%M:%SZ)  ${CI_COMMIT_SHORT_SHA:-by-hand}  ${CI_COMMIT_TITLE:-}"
on_host 'echo "$LINE" >> /d/deploys.log'
echo "--> deployed: https://plebus.milan-kostic.ch"
