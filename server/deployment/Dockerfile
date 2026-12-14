FROM node:24-bookworm-slim@sha256:987aaf3d2df4ec9686fff519d7a4f88b30843b1eed8576c14a045db49fcced96 AS client-build
WORKDIR /build/client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client/index.html client/vite.config.js ./
COPY client/src ./src
COPY client/public ./public
RUN npm run build

FROM node:24-bookworm-slim@sha256:987aaf3d2df4ec9686fff519d7a4f88b30843b1eed8576c14a045db49fcced96 AS server-dependencies
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

FROM node:24-bookworm-slim@sha256:987aaf3d2df4ec9686fff519d7a4f88b30843b1eed8576c14a045db49fcced96 AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 TZ=Europe/Samara
WORKDIR /app/server
COPY --from=server-dependencies --chown=node:node /build/server/node_modules ./node_modules
COPY --chown=node:node server/package.json server/package-lock.json ./
COPY --chown=node:node server/src ./src
COPY --from=client-build --chown=node:node /build/client/dist /app/client/dist
RUN mkdir -p storage/mail && chown node:node storage/mail
USER node
EXPOSE 3001
CMD ["node", "src/index.js"]
