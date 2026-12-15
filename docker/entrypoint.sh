#!/bin/sh
set -eu

# First start: copy the seed workspace into the Docker volume.
if [ ! -f /workspace/factory/apps.json ]; then
  echo "Seeding /workspace from the image template..."
  cp -a /opt/factory-seed/. /workspace/
fi

mkdir -p /home/node/.config/opencode /home/node/.local/share/opencode
if [ ! -f /home/node/.config/opencode/opencode.json ]; then
  cp /opt/opencode/opencode.json /home/node/.config/opencode/opencode.json
fi
if [ ! -f /home/node/.config/opencode/cli.json ]; then
  cp /opt/opencode/cli.json /home/node/.config/opencode/cli.json
fi

# The sandbox commits as a neutral identity; override with env vars if needed.
git config --global user.name "${GIT_AUTHOR_NAME:-Factory Builder}"
git config --global user.email "${GIT_AUTHOR_EMAIL:-factory@localhost}"
git config --global --add safe.directory "*"

exec "$@"
