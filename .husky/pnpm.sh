#!/usr/bin/env sh
# Git hooks fire on the host, which is not a supported Node environment
# (Docker-only dev env; a stray host pnpm may be the wrong version).
# Run pnpm natively only inside the toolbox/devcontainer (FENA_TOOLBOX) or CI.
if [ -n "$FENA_TOOLBOX" ] || [ -n "$CI" ]; then
  exec pnpm "$@"
else
  exec docker compose run --rm -T toolbox pnpm "$@"
fi
