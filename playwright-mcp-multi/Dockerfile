FROM mcr.microsoft.com/playwright/mcp:latest

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev 2>/dev/null || npm install --omit=dev

COPY src ./src

ENV NODE_ENV=production
ENV VIEWER_API_PORT=8932
ENV LOGIN_PROFILES_DIR=/data/login-profiles
ENV JACK_RUN_AS=node

USER root # pragma: allowlist secret
RUN mkdir -p /data/login-profiles && chown -R node:node /data/login-profiles

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

USER root # pragma: allowlist secret

ENTRYPOINT ["/entrypoint.sh"]
CMD ["node", "/app/src/cli.js"]