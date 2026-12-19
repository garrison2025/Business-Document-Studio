#!/bin/sh
set -eu
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
repo=$(git -C "$here" rev-parse --show-toplevel)
out=$(mktemp -d)
mkdir "$out/qa"
ln -s "$repo" "$out/repo"
cp "$here/verify.py" "$here/lifecycle.py" "$here/read-long.py" "$here/long.mjs" "$out/qa/"
node --test "$here/../model.test.mjs"
python "$out/qa/verify.py" > "$out/qa/results.json"
node "$out/qa/long.mjs"
python "$out/qa/read-long.py" > "$out/qa/long-read.txt"
python "$out/qa/lifecycle.py" > "$out/qa/lifecycle.json"
cat "$out/qa/results.json" "$out/qa/long-read.txt" "$out/qa/lifecycle.json"
printf 'Synthetic files and evidence: %s/qa\n' "$out"
