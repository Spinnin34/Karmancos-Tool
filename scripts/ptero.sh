#!/usr/bin/env bash
set -eu
current=$(git rev-parse HEAD)
bun server.ts &
web=$!
stop_web() {
  kill -TERM "$web" 2>/dev/null || true
  wait "$web" || true
}
trap 'stop_web; exit 0' TERM INT
echo "Karmancos Tool $current | watching main"
while kill -0 "$web" 2>/dev/null; do
  sleep 30 &
  wait $!
  remote=$(timeout 20 git ls-remote origin refs/heads/main | cut -f1) || continue
  [[ "$remote" =~ ^[0-9a-f]{40}$ && "$remote" != "$current" ]] || continue
  git fetch --no-tags --depth 1 origin refs/heads/main || continue
  [[ "$(git rev-parse FETCH_HEAD)" == "$remote" ]] || continue
  echo "Deploying commit $remote"
  git checkout -B main FETCH_HEAD || continue
  unset NODE_ENV
  if bash -ec "$APP_BUILD_COMMAND"; then
    stop_web
    export NODE_ENV=production
    exec bash scripts/ptero.sh
  fi
  echo "Build failed, retrying in 30 seconds" >&2
  git checkout -B main "$current"
done
wait "$web"
exit 1
