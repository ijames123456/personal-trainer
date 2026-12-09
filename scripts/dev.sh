#!/usr/bin/env bash
# Starts the Go API and the Vite dev server together; Ctrl+C stops both.
# Run with Git Bash (not WSL bash) from anywhere:  scripts/dev.sh
#
# Env: ADDR (API listen address, default 127.0.0.1:8080), API_TARGET (where
# Vite proxies /api, defaults to ADDR), DATABASE_URL (empty = memory store).
# Does not start Docker and does not run migrations.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ADDR="${ADDR:-127.0.0.1:8080}"
export API_TARGET="${API_TARGET:-http://${ADDR}}"

if [ ! -d "$root/web/node_modules" ]; then
  echo "dev: installing web dependencies (npm ci)"
  (cd "$root/web" && npm ci)
fi

# Build, then run the binary and node directly. `go run` and `npm run` start
# child processes that `kill` from Git Bash does not reach, so the server
# would stay alive after Ctrl+C.
bin_dir="$(mktemp -d)"
pids=()
cleanup() {
  trap - EXIT INT TERM
  # Guard the expansion: empty arrays are "unbound" in bash < 4.4 under set -u.
  if [ "${#pids[@]}" -gt 0 ]; then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
  rm -rf "$bin_dir"
}
trap cleanup EXIT INT TERM

echo "dev: building API"
(cd "$root/api" && go build -o "$bin_dir/server.exe" ./cmd/server)

echo "dev: API on http://${ADDR}"
"$bin_dir/server.exe" &
pids+=($!)

echo "dev: web on http://localhost:5173 (Ctrl+C stops both)"
(cd "$root/web" && exec node node_modules/vite/bin/vite.js) &
pids+=($!)

# Exit as soon as either process dies, so a crashed API is not hidden.
wait -n
echo "dev: a process exited, stopping the other"
