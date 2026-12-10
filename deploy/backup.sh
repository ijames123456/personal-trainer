#!/usr/bin/env bash
# Dumps the database, encrypted for BACKUP_RECIPIENT, into deploy/backups and
# removes copies older than 7 days. Arguments: none. Exit 0 on success.
# Needs: age, and the stack of compose.yaml running.
set -euo pipefail
cd "$(dirname "$0")"

# Only the recipient is read: sourcing .env would run whatever is in it.
recipient="${BACKUP_RECIPIENT:-}"
if [ -z "$recipient" ] && [ -f .env ]; then
  # An editor may add quotes or a CR; neither is part of the key.
  recipient="$(sed -n 's/^BACKUP_RECIPIENT=//p' .env | tr -d "\r\"'")"
fi
if [ -z "$recipient" ]; then
  echo "set BACKUP_RECIPIENT in deploy/.env" >&2
  exit 1
fi

# The dump holds health data: no one else on the machine may read it.
umask 077
mkdir -p backups
target="backups/pt-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
# Write aside and rename, so a failed run never looks like a backup.
trap 'rm -f "$target.part"' EXIT
docker compose exec -T db pg_dump -U pt -d personal_trainer -Fc | age -r "$recipient" >"$target.part"
mv "$target.part" "$target"

find backups -name 'pt-*.dump.age' -mtime +6 -delete
echo "wrote deploy/$target"
