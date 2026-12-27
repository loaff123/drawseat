#!/bin/sh
set -eu
scratch=$(mktemp -d)
node cli.mjs
node cli.mjs --json separate results/profile.json > "$scratch/export.json"
cmp results/six.json "$scratch/export.json"
node cli.mjs --verify "$scratch/export.json"
if node cli.mjs --verify results/broken.json 2>"$scratch/rejection"; then exit 1; fi
grep 'Counts or witnesses differ' "$scratch/rejection"
node tests/oracle.mjs > "$scratch/oracle.json"
cmp results/oracle.json "$scratch/oracle.json"
cat "$scratch/oracle.json"
node tests/check.mjs > "$scratch/check.json"
cmp results/check.json "$scratch/check.json"
if [ "${BENCH:-0}" = 1 ]; then node tests/bench.mjs; fi
if [ "${BROWSER:-0}" = 1 ]; then
 sh build.sh "$scratch/drawseat"
 export CAPTURE=${CAPTURE:-$scratch/screens}
 STATIC_ROOT="$scratch/drawseat" node tests/browser.mjs
 for f in "$CAPTURE"/*.json;do node cli.mjs --verify "$f";done
fi
echo 'Checks passed'
