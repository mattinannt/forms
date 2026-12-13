FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=proxy_ca NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --no-audit --ignore-scripts
COPY web web
COPY shared shared
COPY public public
COPY vite.config.ts tsconfig.json index.html ./
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit

FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
ARG FORMS_REVISION=dev
ARG FORMS_CREATED=1970-01-01T00:00:00Z
LABEL org.opencontainers.image.source="https://github.com/mattinannt/forms" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.revision="${FORMS_REVISION}" \
      org.opencontainers.image.created="${FORMS_CREATED}"
WORKDIR /app
ENV NODE_ENV=production DATABASE_PATH=/data/forms.sqlite FORMS_REVISION=${FORMS_REVISION}
# The runtime needs only node: apply security updates and drop the bundled
# package managers, which the application never uses.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && rm -rf /var/lib/apt/lists/* \
    /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  && mkdir /data && chown node:node /data
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY --chown=node:node package.json LICENSE ./
COPY --chown=node:node server server
COPY --chown=node:node shared shared
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node", "server/main.ts"]
