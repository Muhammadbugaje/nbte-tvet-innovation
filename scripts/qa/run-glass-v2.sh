#!/bin/sh
# Fresh local QA: clean seeded SQLite copy -> Django on 8010 -> glass-v2-qa.mjs
# against an API-mode build already served on 3011. Never touches live data.
set -eu
S="${QA_SCRATCH:?set QA_SCRATCH to a scratch folder}"
pkill -f "runserver 127.0.0.1:8010" 2>/dev/null || true
sleep 1
cp "$S/qa-clean.sqlite3" "$S/qa.sqlite3"
cd "$(dirname "$0")/../../backend"
DATABASE_URL="sqlite:///$S/qa.sqlite3" DJANGO_DEBUG=1 CORS_ALLOWED_ORIGINS=http://127.0.0.1:3011 \
  nohup .venv/bin/python manage.py runserver 127.0.0.1:8010 --noreload > "$S/be.log" 2>&1 &
sleep 4
cd ..
node scripts/qa/glass-v2-qa.mjs
