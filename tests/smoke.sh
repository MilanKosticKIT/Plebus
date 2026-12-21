#!/bin/sh
# Start the server on a throwaway data directory (after npm run build) and check
# the health endpoint and the client page. Runs in the node job of the pipeline.

set -eu

port=18080
tmp="$(mktemp -d)"
PORT=$port DATA_DIR="$tmp" node --disable-warning=ExperimentalWarning server/src/main.ts >"$tmp/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true; rm -rf "$tmp"' EXIT

get() { node -e "fetch('http://127.0.0.1:$port$1').then(async (r) => { if (!r.ok) process.exit(1); process.stdout.write(await r.text()); }, () => process.exit(1))"; }

i=0
until get /api/health >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -gt 30 ]; then cat "$tmp/log"; echo "server did not start"; exit 1; fi
  sleep 0.5
done

get /api/health | grep >/dev/null '"ok":true' || { echo "health: unexpected answer"; exit 1; }
get /api/health | grep >/dev/null '"version":"' || { echo "health: no version"; exit 1; }
get / | grep -i >/dev/null '<html' || { cat "$tmp/log"; echo "client page not served (npm run build?)"; exit 1; }
get /manual/ | grep >/dev/null 'Plebus encyclopedia' || { echo "encyclopedia not served (manual/build.ts)"; exit 1; }
get /manual/building-harbor.html | grep >/dev/null 'Harbor market' || { echo "encyclopedia building page missing"; exit 1; }
echo ok
