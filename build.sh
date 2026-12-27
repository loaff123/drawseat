#!/bin/sh
set -eu
out=${1:-dist/drawseat}
mkdir -p "$(dirname "$out")"
mkdir "$out"
cp .nojekyll LICENSE index.html style.css app.mjs engine.mjs examples.mjs symmetry.mjs "$out/"
