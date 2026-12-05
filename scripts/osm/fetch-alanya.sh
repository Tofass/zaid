#!/usr/bin/env bash
# Download raw OpenStreetMap data for Alanya from the Overpass API.
# Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
set -euo pipefail
cd "$(dirname "$0")/../.."
API="${OVERPASS_API:-https://overpass-api.de/api/interpreter}"
mkdir -p data/osm
for q in hotels districts; do
  echo "Fetching $q from $API"
  curl -sS --fail --retry 3 --retry-delay 10 -m 300 \
    --data-urlencode "data@scripts/osm/alanya-$q.overpassql" \
    -o "data/osm/alanya-$q.raw.json.tmp" "$API"
  # Overpass answers some server errors with HTTP 200 and an HTML page: refuse anything that is not JSON.
  if ! node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "data/osm/alanya-$q.raw.json.tmp" 2>/dev/null; then
    echo "Not JSON from $API:" >&2; sed -e 's/<[^>]*>//g' "data/osm/alanya-$q.raw.json.tmp" | grep -v '^\s*$' | tail -3 >&2
    rm -f "data/osm/alanya-$q.raw.json.tmp"; exit 1
  fi
  mv "data/osm/alanya-$q.raw.json.tmp" "data/osm/alanya-$q.raw.json"
done
printf "%s\n%s\n" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$API" > data/osm/fetched-at.txt
echo "Saved to data/osm/. Next: node scripts/osm/build-alanya.mjs"
