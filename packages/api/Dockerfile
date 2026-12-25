FROM node:22.22.0-alpine3.23

WORKDIR /home/node

RUN apk add --no-cache curl aws-cli jq

COPY --chown=node:node <<'SCRIPT' /home/node/entrypoint.sh
#!/bin/sh
set -e

if [ -n "$AWS_SECRETS_MANAGER_ARN" ]; then
  SECRET_JSON=$(aws secretsmanager get-secret-value \
    --secret-id "$AWS_SECRETS_MANAGER_ARN" \
    --region "${AWS_REGION:-us-east-1}" \
    --query SecretString \
    --output text)

  for key in $(echo "$SECRET_JSON" | jq -r 'keys[]'); do
    value=$(echo "$SECRET_JSON" | jq -r --arg k "$key" '.[$k]')
    export "$key"="$value"
  done
fi

exec "$@"
SCRIPT

RUN chmod +x /home/node/entrypoint.sh

USER node

COPY --chown=node:node package.json package.json
COPY --chown=node:node packages/api/package.json packages/api/package.json
COPY --chown=node:node packages/ui/package.json packages/ui/package.json
COPY --chown=node:node  .yarn .yarn
COPY --chown=node:node  .yarnrc.yml .yarnrc.yml
COPY --chown=node:node  yarn.lock yarn.lock

RUN --mount=type=cache,target=/home/node/.yarn/cache,uid=1000,gid=1000 yarn

COPY --chown=node:node packages/api packages/api

RUN cd packages/api && yarn prisma generate && yarn build && yarn workspaces focus api --production

WORKDIR /home/node/packages/api

ENTRYPOINT ["/home/node/entrypoint.sh"]
CMD ["yarn", "start:prod"]
