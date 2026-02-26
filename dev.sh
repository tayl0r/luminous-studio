#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="vs-3d"
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
CLAUDE_CONFIG_DIR="$HOME/dev/claude-config"
WORKTREE_BASE="$HOME/dev/${PROJECT_NAME}-worktrees"

FEATURE_NAME="${1:-}"

# Determine container name and work directory
if [ -n "$FEATURE_NAME" ]; then
  CONTAINER_NAME="${PROJECT_NAME}-${FEATURE_NAME}"
  WORKTREE_DIR="$WORKTREE_BASE/$FEATURE_NAME"
  BRANCH_NAME="feature/$FEATURE_NAME"

  # Create branch if it doesn't exist
  if ! git -C "$PROJECT_DIR" rev-parse --verify "$BRANCH_NAME" >/dev/null 2>&1; then
    git -C "$PROJECT_DIR" branch "$BRANCH_NAME"
  fi

  # Create worktree if it doesn't exist
  if [ ! -d "$WORKTREE_DIR" ]; then
    mkdir -p "$WORKTREE_BASE"
    git -C "$PROJECT_DIR" worktree add "$WORKTREE_DIR" "$BRANCH_NAME"
  fi

  MOUNT_DIR="$WORKTREE_DIR"
else
  CONTAINER_NAME="${PROJECT_NAME}-main"
  MOUNT_DIR="$PROJECT_DIR"
fi

IMAGE_NAME="${PROJECT_NAME}-dev"

# If container is already running, just attach to it
if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  echo "Container $CONTAINER_NAME is already running. Attaching..."
  docker exec -it -u node "$CONTAINER_NAME" bash
  exit 0
fi

# Build the image
docker build -q -t "$IMAGE_NAME" "$PROJECT_DIR/.devcontainer"

# Remove any stopped container with the same name
docker rm -f "$CONTAINER_NAME" 2>/dev/null || true

# Start the container in detached mode so we can copy files in
# Use -p 0:5173 to let Docker auto-assign a free host port
docker run -d \
  --name "$CONTAINER_NAME" \
  -v "$MOUNT_DIR:/workspaces/$PROJECT_NAME" \
  -p "0:5173" \
  -w "/workspaces/$PROJECT_NAME" \
  "$IMAGE_NAME" \
  sleep infinity

# Display assigned port
HOST_PORT=$(docker port "$CONTAINER_NAME" 5173 | head -1 | cut -d: -f2)
echo "Container: $CONTAINER_NAME"
echo "Port:      localhost:$HOST_PORT -> 5173"
echo "Code:      $MOUNT_DIR"

# Create .claude dir in container and copy config
docker exec "$CONTAINER_NAME" mkdir -p /home/node/.claude

if [ -d "$CLAUDE_CONFIG_DIR/.claude" ]; then
  docker cp "$CLAUDE_CONFIG_DIR/.claude/." "$CONTAINER_NAME:/home/node/.claude/"
  echo "Copied .claude/ config into container"
fi

if [ -f "$CLAUDE_CONFIG_DIR/.claude.json" ]; then
  docker cp "$CLAUDE_CONFIG_DIR/.claude.json" "$CONTAINER_NAME:/home/node/.claude.json"
  echo "Copied .claude.json into container"
fi

# Fix ownership (docker cp copies as root)
docker exec "$CONTAINER_NAME" chown -R node:node /home/node/.claude 2>/dev/null || true
docker exec "$CONTAINER_NAME" chown node:node /home/node/.claude.json 2>/dev/null || true

# Attach to the container
echo "Attaching to container..."
docker exec -it -u node "$CONTAINER_NAME" bash
