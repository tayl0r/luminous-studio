# Multi-Worktree Devcontainer Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the single-container dev.sh with a worktree-aware multi-container workflow that shares Claude config via copy.

**Architecture:** Two host-side scripts (dev.sh, dev-save.sh) manage git worktrees and Docker containers. Claude config lives at ~/dev/claude-config/ and gets copied into containers at start. docker cp is used (not bind mounts) so each container has isolated session state.

**Tech Stack:** Bash, Docker, git worktrees

---

### Task 1: Initialize the project as a git repo

This project is not currently a git repo. Worktrees require git.

**Files:**
- Create: `.gitignore`

**Step 1: Create .gitignore first**

Write `.gitignore`:
```
node_modules/
```

**Step 2: Initialize git repo**

Run:
```bash
cd /Users/taylor/dev/vs-3d
git init
git add -A
git commit -m "Initial commit"
```

Expected: Clean git repo with all current files committed, node_modules excluded.

---

### Task 2: Create ~/dev/claude-config/ host config directory

Populate the shared config directory from the existing ~/.claude/ host config.

**Files:**
- Create: `~/dev/claude-config/.claude/settings.json`
- Create: `~/dev/claude-config/.claude/settings.local.json`
- Create: `~/dev/claude-config/.claude/keybindings.json`
- Create: `~/dev/claude-config/.claude/plugins/` (full copy)
- Create: `~/dev/claude-config/.claude.json`

**Step 1: Create directory structure and copy config**

Run:
```bash
mkdir -p ~/dev/claude-config/.claude
cp ~/.claude/settings.json ~/dev/claude-config/.claude/
[ -f ~/.claude/settings.local.json ] && cp ~/.claude/settings.local.json ~/dev/claude-config/.claude/
[ -f ~/.claude/keybindings.json ] && cp ~/.claude/keybindings.json ~/dev/claude-config/.claude/
[ -d ~/.claude/plugins ] && cp -r ~/.claude/plugins ~/dev/claude-config/.claude/plugins
cp ~/.claude.json ~/dev/claude-config/.claude.json
```

**Step 2: Verify the structure**

Run:
```bash
find ~/dev/claude-config -maxdepth 3 -type f | head -20
```

Expected: Should show settings.json, keybindings.json, .claude.json, and plugin files.

---

### Task 3: Rewrite dev.sh

Replace the current dev.sh with the worktree-aware, multi-container version.

**Files:**
- Modify: `dev.sh`

**Step 1: Write the new dev.sh**

Key design decisions applied from review:
- If container is already running, attach to it instead of destroying it
- `mkdir -p` inside container before `docker cp` to avoid failure
- Let Docker auto-assign the host port (`-p 0:5173`) to avoid race conditions
- Worktrees stored outside the project at `~/dev/<project>-worktrees/<feature>/`
- Separate chown calls with proper error handling

Write `dev.sh`:

```bash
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
```

**Step 2: Make it executable**

Run: `chmod +x dev.sh`

**Step 3: Commit**

```bash
git add dev.sh
git commit -m "feat: rewrite dev.sh for multi-worktree devcontainers"
```

---

### Task 4: Create dev-save.sh

**Files:**
- Create: `dev-save.sh`

**Step 1: Write dev-save.sh**

Key design decisions from review:
- Copy the entire `.claude/` directory back instead of guessing individual auth filenames
- Verify the container exists and is running

Write `dev-save.sh`:

```bash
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
```

**Step 2: Make it executable**

Run: `chmod +x dev-save.sh`

**Step 3: Commit**

```bash
git add dev-save.sh
git commit -m "feat: add dev-save.sh to copy Claude config from containers"
```

---

### Task 5: Update devcontainer.json

Remove the named volume mount since we're using the copy approach now.

**Files:**
- Modify: `.devcontainer/devcontainer.json`

**Step 1: Update devcontainer.json**

Remove the mounts section:

```json
{
  "name": "3D Browser Game",
  "build": {
    "dockerfile": "Dockerfile"
  },
  "forwardPorts": [5173],
  "customizations": {
    "vscode": {
      "extensions": [
        "dbaeumer.vscode-eslint",
        "esbenp.prettier-vscode"
      ]
    }
  },
  "postCreateCommand": "npm install",
  "remoteUser": "node"
}
```

**Step 2: Commit**

```bash
git add .devcontainer/devcontainer.json
git commit -m "chore: remove volume mount from devcontainer.json, config is now copied"
```

---

### Task 6: Manual test — run dev.sh without a feature name

**Step 1: Run dev.sh with no arguments**

Run: `./dev.sh`

Expected: Container `vs-3d-main` starts, shows assigned port, Claude config is copied in, you get a bash prompt.

**Step 2: Inside the container, verify config was copied**

Run inside container:
```bash
ls -la ~/.claude/
cat ~/.claude/settings.json | head -5
```

Expected: Settings and plugins are present.

**Step 3: Run dev.sh again in another terminal**

Run: `./dev.sh`

Expected: Should print "Container vs-3d-main is already running. Attaching..." and give you a second shell into the same container.

**Step 4: Exit and clean up**

```bash
exit
docker rm -f vs-3d-main
```

---

### Task 7: Manual test — run dev.sh with a feature name

**Step 1: Start a feature container**

Run: `./dev.sh test-feature`

Expected: Creates branch `feature/test-feature`, worktree at `~/dev/vs-3d-worktrees/test-feature/`, container `vs-3d-test-feature`.

**Step 2: Verify worktree from another terminal**

```bash
git -C /Users/taylor/dev/vs-3d worktree list
ls ~/dev/vs-3d-worktrees/test-feature/
```

Expected: Shows main worktree and the feature worktree. Feature worktree contains project files.

**Step 3: Start a second feature container simultaneously**

From another terminal:
```bash
cd /Users/taylor/dev/vs-3d
./dev.sh test-feature-2
```

Expected: Second container starts on a different auto-assigned port. Both run simultaneously.

**Step 4: Clean up**

```bash
docker rm -f vs-3d-test-feature vs-3d-test-feature-2
git -C /Users/taylor/dev/vs-3d worktree remove ~/dev/vs-3d-worktrees/test-feature
git -C /Users/taylor/dev/vs-3d worktree remove ~/dev/vs-3d-worktrees/test-feature-2
git -C /Users/taylor/dev/vs-3d branch -d feature/test-feature feature/test-feature-2
```

---

### Task 8: Manual test — auth bootstrap + dev-save.sh

**Step 1: Start a container and login to Claude**

Run: `./dev.sh auth-test`

Inside the container:
```bash
claude
# Complete the OAuth login flow
```

**Step 2: Verify what auth files Claude created**

Inside the container (after logging in):
```bash
ls -la ~/.claude/
```

Note which files are new — likely `.credentials.json` or similar.

**Step 3: From the host, save config back**

Run: `./dev-save.sh auth-test`

Expected: Shows list of saved files including any new auth credential files.

**Step 4: Start a new container and verify auth works**

```bash
./dev.sh auth-test-2
```

Inside the container:
```bash
claude
# Should NOT prompt for login — should just work
```

**Step 5: Clean up test containers and worktrees**

```bash
docker rm -f vs-3d-auth-test vs-3d-auth-test-2
git -C /Users/taylor/dev/vs-3d worktree remove ~/dev/vs-3d-worktrees/auth-test
git -C /Users/taylor/dev/vs-3d worktree remove ~/dev/vs-3d-worktrees/auth-test-2
git -C /Users/taylor/dev/vs-3d branch -d feature/auth-test feature/auth-test-2
```
