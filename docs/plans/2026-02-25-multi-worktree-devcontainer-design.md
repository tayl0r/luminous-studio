# Multi-Worktree Devcontainer Design

## Problem

Working on multiple features simultaneously in a project requires running multiple devcontainers. Each container needs Claude Code with working auth, settings, and plugins without requiring manual login every time.

## Solution

A copy-based approach where Claude config lives at `~/dev/claude-config/` on the host and gets copied into containers at start time. Changes can be copied back to the host via a separate script.

## Host Config Directory

```
~/dev/claude-config/
  .claude/                 # Copied to /home/node/.claude/ in container
    settings.json
    settings.local.json
    keybindings.json
    plugins/               # Skills, plugins, caches
    .credentials.json      # Auth credentials (populated after first container login + dev-save.sh)
  .claude.json             # Copied to /home/node/.claude.json in container
```

This is the single source of truth. No dependency on `~/.claude/` on the host.

## Scripts

### `dev.sh <feature-name>`

Runs on the host. Creates a worktree and starts a devcontainer.

1. If `<feature-name>` provided:
   - Create git branch `feature/<feature-name>` if it doesn't exist
   - Create git worktree at `~/dev/vs-3d-worktrees/<feature-name>/` if it doesn't exist
   - Mount the worktree as project code
2. If no feature name: mount the project root directly (main branch)
3. Build Docker image from `.devcontainer/Dockerfile`
4. Start container named `vs-3d-<feature-name>` (or `vs-3d-main`)
5. Auto-assign port: scan from 5173 upward, pick first available
6. Copy `~/dev/claude-config/.claude/` into `/home/node/.claude/` in the container
7. Copy `~/dev/claude-config/.claude.json` into `/home/node/.claude.json` in the container
8. Attach to the container's bash shell

### `dev-save.sh <feature-name>`

Runs on the host. Copies config and auth from a running container back to `~/dev/claude-config/`.

1. Find container `vs-3d-<feature-name>`
2. Copy `/home/node/.claude/settings.json` back
3. Copy `/home/node/.claude/settings.local.json` back
4. Copy `/home/node/.claude/keybindings.json` back
5. Copy `/home/node/.claude/plugins/` back
6. Copy `/home/node/.claude.json` back to `.claude.json`
7. Copy any auth credential files back (included in the full `.claude/` copy)

## Auth Bootstrap Flow

1. First time ever: run `./dev.sh some-feature`, start `claude`, login via OAuth
2. Run `./dev-save.sh some-feature` from host to copy auth back to `~/dev/claude-config/`
3. Every future container: auth is copied in by `dev.sh`, `claude` just works

## Container Naming & Ports

- Container name: `vs-3d-<feature-name>` (e.g. `vs-3d-auth-system`, `vs-3d-main`)
- Ports: Docker auto-assigns a free host port via `-p 0:5173`. Script displays the assigned port.
- Multiple containers can run simultaneously with no conflicts.
- Re-running dev.sh for an existing running container attaches to it instead of destroying it.

## Session State

Each container has its own isolated session state (history, todos, tasks, debug logs). These are container-local and not shared. Only config, plugins, and auth are shared via the copy mechanism.

## Dockerfile

Unchanged from current. The existing Dockerfile already installs Claude Code, git, and other tools. No entrypoint changes needed since copying happens via `docker cp` before attaching.
