#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="vs-3d"
CONTAINER_NAME="${PROJECT_NAME}-dev"

echo "Stopping and removing container $CONTAINER_NAME..."
docker rm -f "$CONTAINER_NAME" 2>/dev/null || true

exec "$(dirname "$0")/dev.sh"
