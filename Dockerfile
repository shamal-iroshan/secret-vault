# syntax=docker/dockerfile:1

# ---- Build ---------------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ---- Runtime: static files on unprivileged nginx (uid 101, port 8080) ----
FROM nginxinc/nginx-unprivileged:1.29-alpine

LABEL org.opencontainers.image.title="secret-vault" \
      org.opencontainers.image.description="Private client-side encrypted vault"

# Rendered at container start by 40-vault-config.sh
COPY docker/nginx.conf.template docker/security-headers.conf docker/env.template.js /etc/vault/
COPY --chmod=0755 docker/40-vault-config.sh /docker-entrypoint.d/40-vault-config.sh
COPY --from=build /app/dist /usr/share/nginx/html

# The config script writes here; nginx serves /env.js from it.
USER root
RUN rm -f /usr/share/nginx/html/env.js \
 && mkdir -p /tmp/vault && chown 101:101 /tmp/vault
USER 101

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
