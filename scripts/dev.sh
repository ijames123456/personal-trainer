#!/usr/bin/env bash
# Starts the Go API and the Vite dev server together; SIGTERM stops both
# (Ctrl+C is meant to, but has not been tried in a real terminal).
# Run with Git Bash (not WSL bash) from anywhere:  scripts/dev.sh
#
# Env: ADDR (API listen address as host:port, default 127.0.0.1:8080),
# API_TARGET (where Vite proxies /api; defaults to ADDR, with an empty or
# wildcard host replaced by 127.0.0.1), DATABASE_URL (empty = memory store).
# ALLOW_SIGNUP (default 1 here, 0 in the server itself).
# Does not start Docker and does not run migrations.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ADDR="${ADDR:-127.0.0.1:8080}"
# Development only: the server keeps sign-up closed unless told otherwise.
export ALLOW_SIGNUP="${ALLOW_SIGNUP:-1}"

case "$ADDR" in
  *:*) ;;
  *) echo "dev: ADDR must be host:port, got a value without ':'" >&2; exit 2 ;;
esac
host="${ADDR%:*}"
port="${ADDR##*:}"
# Go treats an empty port or 0 as "pick any free port", which would leave the
# proxy and the printed link pointing at the wrong place without any error.
case "$port" in
  "" | *[!0-9]* | 0*)
    echo "dev: ADDR port must be a number from 1 to 65535" >&2; exit 2 ;;
esac
if [ "${#port}" -gt 5 ] || [ "$port" -gt 65535 ]; then
  echo "dev: ADDR port must be a number from 1 to 65535" >&2; exit 2
fi
# A listen address may be a wildcard, but a client cannot connect to one
# (Windows refuses 0.0.0.0), so the proxy and the printed link use loopback.
case "$host" in
  "" | "0.0.0.0" | "[::]") host="127.0.0.1" ;;
esac
export API_TARGET="${API_TARGET:-http://${host}:${port}}"

if [ ! -d "$root/web/node_modules" ]; then
  echo "dev: installing web dependencies (npm ci)"
  (cd "$root/web" && npm ci)
fi

# Run the binary and node directly. `go run` and `npm run` start child
# processes that `kill` from Git Bash does not reach, so the server would
# stay alive after Ctrl+C.
bin_dir=""
pids=()
cleanup() {
  trap - EXIT INT TERM
  # Guard the expansion: empty arrays are "unbound" in bash < 4.4 under set -u.
  if [ "${#pids[@]}" -gt 0 ]; then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
  if [ -n "$bin_dir" ]; then
    rm -rf "$bin_dir"
  fi
}
# Set before mktemp so a signal in between cannot leave the folder behind.
# INT and TERM must exit: a handler that only returns lets the script go on
# (even into the build and start steps) after cleanup has cleared the traps.
trap cleanup EXIT
trap 'cleanup; exit 130' INT
trap 'cleanup; exit 143' TERM
bin_dir="$(mktemp -d)"

echo "dev: building API"
(cd "$root/api" && go build -o "$bin_dir/server.exe" ./cmd/server)

echo "dev: API on http://${host}:${port}"
"$bin_dir/server.exe" &
pids+=($!)

# --strictPort: fail when 5173 is busy instead of moving to another port,
# so the link printed below is always right.
echo "dev: web on http://localhost:5173"
(cd "$root/web" && exec node node_modules/vite/bin/vite.js --strictPort) &
pids+=($!)

# Exit as soon as either process dies, so a crashed API is not hidden.
# `|| status=$?` keeps set -e from exiting before the message is printed.
status=0
wait -n || status=$?
echo "dev: a process exited (status ${status}), stopping the other" >&2
exit "$status"
