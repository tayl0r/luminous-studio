#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="vs-3d"
CLAUDE_CONFIG_DIR="$HOME/dev/claude-config"

FEATURE_NAME="${1:-}"

if [ -n "$FEATURE_NAME" ]; then
  CONTAINER_NAME="${PROJECT_NAME}-${FEATURE_NAME}"
else
  CONTAINER_NAME="${PROJECT_NAME}-main"
fi

# Check container exists (running or stopped)
if ! docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  echo "Error: Container '$CONTAINER_NAME' not found."
  echo "Available containers:"
  docker ps -a --format '{{.Names}}' | grep "^${PROJECT_NAME}-" || echo "  (none)"
  exit 1
fi

echo "Saving Claude config from container '$CONTAINER_NAME' to $CLAUDE_CONFIG_DIR"

mkdir -p "$CLAUDE_CONFIG_DIR/.claude"

# Copy the entire .claude/ directory back (includes auth, settings, plugins, everything)
docker cp "$CONTAINER_NAME:/home/node/.claude/." "$CLAUDE_CONFIG_DIR/.claude/" && echo "  Saved .claude/" || echo "  Warning: failed to copy .claude/"

# Copy .claude.json back
docker cp "$CONTAINER_NAME:/home/node/.claude.json" "$CLAUDE_CONFIG_DIR/.claude.json" 2>/dev/null && echo "  Saved .claude.json" || echo "  Warning: no .claude.json found"

echo ""
echo "Saved files:"
find "$CLAUDE_CONFIG_DIR" -maxdepth 3 -type f | sort
echo ""
echo "Done."
