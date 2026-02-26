FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y \
    git \
    curl \
    ca-certificates \
    python3 \
    python3-pip \
    ripgrep \
    jq \
    procps \
    && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm

USER node
RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH="/home/node/.local/bin:$PATH"
WORKDIR /workspaces/vs-3d
