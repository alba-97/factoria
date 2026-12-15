FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    git \
    ca-certificates \
    curl \
    ripgrep \
    procps \
  && rm -rf /var/lib/apt/lists/*

RUN npm install -g @opencode/cli@2.4.1

ENV HOME=/home/node
ENV TERM=xterm-256color
WORKDIR /workspace

RUN mkdir -p /opt/opencode /home/node/.config/opencode /home/node/.local/share/opencode
COPY docker/opencode.json /opt/opencode/opencode.json
COPY docker/cli.json /opt/opencode/cli.json
COPY docker/clipboard-xclip.sh /usr/local/bin/xclip
RUN chmod +x /usr/local/bin/xclip \
  && ln -sf /usr/local/bin/xclip /usr/local/bin/xsel \
  && mkdir -p /clipboard

COPY docker/seed/apps /opt/factory-seed/apps
COPY docker/seed/factory /opt/factory-seed/factory
COPY docker/seed/README.md /opt/factory-seed/README.md
COPY docker/entrypoint.sh /usr/local/bin/factory-entrypoint
RUN chmod +x /usr/local/bin/factory-entrypoint

EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/factory-entrypoint"]
CMD ["node", "factory/serve.js"]
