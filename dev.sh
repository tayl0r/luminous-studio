#!/usr/bin/env bash
set -euo pipefail

IMAGE_NAME="vs-3d-dev"
CONTAINER_NAME="vs-3d-dev"
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Build the image
docker build -t "$IMAGE_NAME" "$PROJECT_DIR/.devcontainer"

# Remove any existing container with the same name
docker rm -f "$CONTAINER_NAME" 2>/dev/null || true

# Run the container
docker run -it \
  --name "$CONTAINER_NAME" \
  -v "$PROJECT_DIR:/workspaces/vs-3d" \
  -v "${CONTAINER_NAME}-claude-auth:/home/node/.claude" \
  -p 5183:5173 \
  -w /workspaces/vs-3d \
  "$IMAGE_NAME" \
  bash
