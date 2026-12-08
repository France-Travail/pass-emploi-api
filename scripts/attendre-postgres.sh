#!/usr/bin/env bash
# Attend qu'un service Postgres du docker compose accepte les connexions.
set -euo pipefail
service="$1"
for _ in $(seq 1 30); do
  if docker compose exec -T "$service" pg_isready -q; then exit 0; fi
  sleep 1
done
echo "Postgres ($service) ne répond pas" >&2
exit 1
