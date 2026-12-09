#!/bin/sh
# TailWatch: sync agent output (../agent/data/) into web/data/ for the dashboard.
# - copies portfolio.json and universe.json as-is
# - converts decisions.jsonl -> decisions.json (latest 200 entries, chronological)
# Safe to re-run. Run from anywhere; paths resolve relative to this script.
set -eu

WEB_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SRC_DIR="$WEB_DIR/../agent/data"
DST_DIR="$WEB_DIR/data"

mkdir -p "$DST_DIR"

fail=0
for f in portfolio.json universe.json; do
  if [ -f "$SRC_DIR/$f" ]; then
    cp "$SRC_DIR/$f" "$DST_DIR/$f"
    echo "copied $f"
  else
    echo "WARN: missing $SRC_DIR/$f (kept existing $DST_DIR/$f if any)" >&2
    fail=1
  fi
done

if [ -f "$SRC_DIR/decisions.jsonl" ]; then
  python3 - "$SRC_DIR/decisions.jsonl" "$DST_DIR/decisions.json" <<'PY'
import json, sys
src, dst = sys.argv[1], sys.argv[2]
rows = []
with open(src, encoding="utf-8") as fh:
    for line in fh:
        line = line.strip()
        if line:
            rows.append(json.loads(line))
rows = rows[-200:]  # latest 200, chronological order (app.js sorts newest-first)
with open(dst, "w", encoding="utf-8") as fh:
    json.dump(rows, fh, indent=2, ensure_ascii=False)
    fh.write("\n")
print(f"converted decisions.jsonl -> decisions.json ({len(rows)} entries)")
PY
else
  echo "WARN: missing $SRC_DIR/decisions.jsonl (kept existing $DST_DIR/decisions.json if any)" >&2
  fail=1
fi

# Validate what we just wrote.
python3 - "$DST_DIR" <<'PY'
import json, os, sys
d = sys.argv[1]
for f in ("portfolio.json", "universe.json", "decisions.json"):
    p = os.path.join(d, f)
    if os.path.exists(p):
        json.load(open(p, encoding="utf-8"))
        print(f"valid JSON: {f}")
PY

exit $fail
