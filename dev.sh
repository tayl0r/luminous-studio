#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="vs-3d"
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
CLAUDE_CONFIG_DIR="$HOME/dev/claude-config"
CONTAINER_NAME="${PROJECT_NAME}-dev"
IMAGE_NAME="${PROJECT_NAME}-dev"

# Read OAuth token for Claude Code auth
OAUTH_TOKEN_FILE="$CLAUDE_CONFIG_DIR/oauth-token"
if [ -f "$OAUTH_TOKEN_FILE" ]; then
  CLAUDE_CODE_OAUTH_TOKEN="$(cat "$OAUTH_TOKEN_FILE")"
fi

# Read or create port config
DEV_CONFIG="$PROJECT_DIR/.devcontainer/config.json"
if [ ! -f "$DEV_CONFIG" ]; then
  read -rp "Port range start (e.g. 5190): " PORT_START
  read -rp "Port count [10]: " PORT_COUNT
  PORT_COUNT="${PORT_COUNT:-10}"
  mkdir -p "$(dirname "$DEV_CONFIG")"
  printf '{\n  "portStart": %s,\n  "portCount": %s\n}\n' "$PORT_START" "$PORT_COUNT" > "$DEV_CONFIG"
  echo "Created $DEV_CONFIG"
fi
PORT_START=$(jq -r '.portStart' "$DEV_CONFIG")
PORT_COUNT=$(jq -r '.portCount' "$DEV_CONFIG")
PORT_END=$((PORT_START + PORT_COUNT - 1))

# If container is already running, just attach a new shell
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
DOCKER_RUN_ARGS=(
  -d
  --name "$CONTAINER_NAME"
  -v "$PROJECT_DIR:/workspaces/$PROJECT_NAME"
  -p "${PORT_START}-${PORT_END}:${PORT_START}-${PORT_END}"
  -w "/workspaces/$PROJECT_NAME"
)
if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  DOCKER_RUN_ARGS+=(-e "CLAUDE_CODE_OAUTH_TOKEN=$CLAUDE_CODE_OAUTH_TOKEN")
else
  echo "Warning: CLAUDE_CODE_OAUTH_TOKEN not set — Claude auth may require manual login"
fi

docker run "${DOCKER_RUN_ARGS[@]}" "$IMAGE_NAME" sleep infinity

echo "Container: $CONTAINER_NAME"
echo "Ports:     ${PORT_START}-${PORT_END} (each worktree picks an unused port)"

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

# Fix ownership (docker cp copies files with host UID, need root to chown)
docker exec -u root "$CONTAINER_NAME" chown -R node:node /home/node/.claude
docker exec -u root "$CONTAINER_NAME" chown node:node /home/node/.claude.json 2>/dev/null || true

# Attach to the container
echo "Attaching to container..."
docker exec -it -u node "$CONTAINER_NAME" bash
