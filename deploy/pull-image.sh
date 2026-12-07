#!/usr/bin/env bash
# Pull only; callers must deploy only after this script succeeds.
set -Eeuo pipefail
[[ $# -eq 1 && "$1" =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]] || {
  echo 'Expected an immutable GHCR image reference' >&2
  exit 2
}
image=$1
for attempt in 1 2 3 4 5; do
  echo "Pulling image (attempt $attempt/5); completed layers can be reused."
  if docker pull "$image"; then exit 0; fi
  if (( attempt < 5 )); then
    delay=$((15 * 2 ** (attempt - 1)))
    echo "Pull failed; retrying in ${delay}s."
    sleep "$delay"
  fi
done
echo 'GHCR pull failed after 5 attempts. Check server access to ghcr.io and pkg-containers.githubusercontent.com; application switch has not started.' >&2
exit 1
