# Build the PWA, then serve the files with Caddy.
FROM node:24 AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The Caddyfile is mounted by deploy/compose.yaml, so editing it needs no rebuild.
FROM caddy:2
COPY --from=build /src/dist /srv
