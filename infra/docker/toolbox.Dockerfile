# Dev toolbox: every Node/pnpm command runs here (host needs only Docker, git, gh).
FROM node:26-alpine
# git: lint-staged/husky inspect the index; bash: hook scripts.
RUN apk add --no-cache git bash \
 && npm i -g pnpm@12 \
 && pnpm config set --global store-dir /pnpm/store \
 && git config --system --add safe.directory /app
ENV PNPM_HOME=/pnpm \
    FENA_TOOLBOX=1
WORKDIR /app
CMD ["sh"]
