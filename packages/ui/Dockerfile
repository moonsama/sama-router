FROM node:22.12-bullseye as builder

ARG VITE_BACKEND_API_URL
ARG VITE_RECAPTCHA_SITEKEY

WORKDIR /home/node

USER node

COPY --chown=node:node package.json package.json
COPY --chown=node:node packages/api/package.json packages/api/package.json
COPY --chown=node:node packages/ui/package.json packages/ui/package.json
COPY --chown=node:node  .yarn .yarn
COPY --chown=node:node  .yarnrc.yml .yarnrc.yml
COPY --chown=node:node  yarn.lock yarn.lock

RUN --mount=type=cache,target=/home/node/.yarn/cache,uid=1000,gid=1000 yarn 

COPY --chown=node:node packages/ui packages/ui

WORKDIR /home/node/packages/ui

RUN yarn build

FROM scratch

COPY --from=builder /home/node/packages/ui/build /
