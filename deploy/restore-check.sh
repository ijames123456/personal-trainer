#!/usr/bin/env bash
# Proves that a backup can be restored: loads it into a throwaway database,
# counts the accounts, then drops it. The real database is not touched.
# Arguments: $1 backup file, $2 age identity (private key) file.
# Run it where the private key may be, not on the server.
# Exit 0 when the restore worked.
set -euo pipefail
if [ $# -ne 2 ]; then
  echo "usage: restore-check.sh BACKUP.dump.age IDENTITY_FILE" >&2
  exit 2
fi
backup="$(realpath "$1")"
identity="$(realpath "$2")"
cd "$(dirname "$0")"
scratch=personal_trainer_restore_check

# Runs a PostgreSQL client program inside the db container. Arguments: the
# program and its options. Returns its exit status.
in_db() {
  docker compose exec -T db "$@"
}

# A run that was killed may have left the scratch database behind.
in_db dropdb -U pt --if-exists "$scratch"
in_db createdb -U pt "$scratch"
trap 'in_db dropdb -U pt "$scratch"' EXIT
age -d -i "$identity" "$backup" | in_db pg_restore -U pt -d "$scratch" --exit-on-error --no-owner
accounts="$(in_db psql -U pt -d "$scratch" -tAc 'SELECT count(*) FROM users')"
echo "restore ok, accounts in the backup: $accounts"
