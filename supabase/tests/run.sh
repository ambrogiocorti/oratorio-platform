#!/usr/bin/env bash
# Esegue le migrazioni e i test RLS su un Postgres locale usa-e-getta.
# Uso: supabase/tests/run.sh   (richiede postgres 15+ installato)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DIR="$(mktemp -d)"
PORT="${PGPORT_TEST:-55432}"
if [ "$(id -u)" = 0 ]; then RUN="runuser -u postgres --"; chown -R postgres "$DIR"; else RUN=""; fi
trap '$RUN "$PGBIN/pg_ctl" -D "$DIR" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
$RUN "$PGBIN/initdb" -D "$DIR" -U postgres >/dev/null 2>&1
$RUN "$PGBIN/pg_ctl" -D "$DIR" -o "-p $PORT -k /tmp -c listen_addresses=''" -l "$DIR/log" start >/dev/null
PSQL=(psql -h /tmp -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -o /dev/null)
"${PSQL[@]}" -f "$HERE/00_stub_supabase.sql"
for f in "$HERE"/../migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
for f in "$HERE"/[1-9]*.sql; do echo "== $(basename "$f")"; "${PSQL[@]}" -f "$f" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE|ERROR):  /  /"; done
echo "Tutti i test sono passati."
