#!/bin/sh
# Nightly balancing benchmark (job balance-nightly, pipeline schedule on develop at 01:00):
# the simulator plays every map type and start amount with 5 seeds for three game hours and
# compares the result with the previous night. Nothing runs when develop has no new commit:
# the previous report (artifact of the last successful balance-nightly job on this branch)
# names the commit it measured, and is then kept as this night's artifact.
set -eu

out=sim-report
mkdir -p "$out/duel" previous/duel
api="$CI_API_V4_URL/projects/$CI_PROJECT_ID/jobs/artifacts/$CI_COMMIT_REF_NAME/raw/$out"
fetch() {
  wget -q --header "JOB-TOKEN: $CI_JOB_TOKEN" -O "previous/$1" "$api/$1?job=$CI_JOB_NAME" || rm -f "previous/$1"
}
for f in commit.txt medians.json summary.md compare.md duel/medians.json duel/summary.md duel/compare.md; do fetch "$f"; done

if [ -f previous/commit.txt ] && [ "$(cat previous/commit.txt)" = "$CI_COMMIT_SHA" ]; then
  echo "develop is still at $CI_COMMIT_SHORT_SHA, measured last night: no run."
  cp -R previous/* "$out/"
  exit 0
fi

node --disable-warning=ExperimentalWarning sim/cli.ts --seeds 1-5 --minutes 180 --workers 4 --out "$out"
echo "$CI_COMMIT_SHA" > "$out/commit.txt"

if [ -f previous/medians.json ]; then
  node --disable-warning=ExperimentalWarning sim/compare.ts previous/medians.json "$out/medians.json" \
    "$(cut -c1-8 previous/commit.txt)" "$CI_COMMIT_SHORT_SHA" | tee "$out/compare.md"
else
  echo "First night: nothing to compare with." | tee "$out/compare.md"
fi

# Two bots on one map (#31): who gets the ore veins, does one block the other.
# Three seeds keep the job short; the games take twice as long with two bots.
node --disable-warning=ExperimentalWarning sim/cli.ts --bots 2 --seeds 1-3 --minutes 180 --workers 4 --out "$out/duel"
if [ -f previous/duel/medians.json ]; then
  node --disable-warning=ExperimentalWarning sim/compare.ts previous/duel/medians.json "$out/duel/medians.json" \
    "$(cut -c1-8 previous/commit.txt)" "$CI_COMMIT_SHORT_SHA" | tee "$out/duel/compare.md"
else
  echo "First night with two bots: nothing to compare with." | tee "$out/duel/compare.md"
fi
