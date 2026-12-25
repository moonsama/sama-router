# sama-router

A cross-chain router for moving tokens (native, ERC-20, ERC-721, ERC-1155)
between EVM chains via Moonsama `MultiverseV3` portal contracts.

The backend acts as the **oracle**: it signs the payloads that authorise a
deposit (`enrapture`) on the source chain and a mint (`summon`) on the
destination chain, and it tracks each transfer's lifecycle by reading the
portal contracts and a GraphQL indexer. The on-chain portal contracts
themselves live in a separate repository — this repo contains only the
off-chain router (API + UI).

## 🧰 Tech stack

TypeScript · NestJS · Prisma / PostgreSQL · ethers v6 · AWS KMS · React + Vite · Chakra UI · wagmi / viem

## 📦 Packages

| Package | Path | Description |
|---|---|---|
| `api` | [`packages/api`](packages/api) | NestJS oracle service: signs `enrapture`/`summon` payloads, nonce + reCAPTCHA gating, confirmation cron jobs, gas-price updates. |
| `ui` | [`packages/ui`](packages/ui) | React + Vite frontend for initiating and tracking transfers. |

### Signing key

The oracle signs with either a local private key (`EVM_PRIVATE_KEY_OVERRIDE`,
intended for development) or an **AWS KMS** key (production). See
[`packages/api/src/aws-kms`](packages/api/src/aws-kms).

### Networks & contracts it talks to

Routes, chains and contract addresses are stored in the database (see the seed
scripts in [`packages/api/scripts`](packages/api/scripts)). The default seed
targets the public Exosama network (chain id `2109`):

| Item | Address |
|---|---|
| `MultiverseV3` portal | `0x79b36e2f25dd566387a6e8d7d38c590f5013c9f9` |
| `MultiverseV3` warehouse | `0x7d61b7db8cd00a938dba1f97b74924c10c44bac9` |

These are public on-chain addresses; adjust them for your own deployment.

## 📁 Repo structure

```
sama-router/
├── packages/
│   ├── api/   # NestJS oracle service (Prisma, ethers, AWS KMS)
│   └── ui/    # React + Vite frontend
├── docker-compose.yaml   # local Postgres + dev container
└── .devcontainer/        # VS Code dev container
```

## 🚀 Getting started

### Prerequisites

- [Node.js 20+](https://nodejs.org) with [Corepack](https://nodejs.org/api/corepack.html) (`corepack enable`) — the repo pins Yarn 4.
- Docker (for a local Postgres), or any PostgreSQL 14+ instance.

> The repository also ships a VS Code **Dev Container** (`.devcontainer/`) and a
> set of tasks (`.vscode/tasks.json`) that wire everything together. The steps
> below are the equivalent manual commands.

### 1. Install

```bash
corepack enable
yarn install --immutable
```

### 2. Start Postgres

```bash
docker compose up -d db   # exposes postgres on localhost:5891
```

### 3. API

```bash
cd packages/api
cp .env.example .env            # defaults use a throwaway key + Google reCAPTCHA test keys
# point DATABASE_URL at your Postgres, e.g.
#   postgresql://postgres:postgres@localhost:5891/msama_router
yarn prisma migrate deploy      # apply the schema
yarn ts-node -r tsconfig-paths/register scripts/seed.ts   # optional baseline data
yarn start:dev                  # http://localhost:3230 (Swagger at /api/v1/docs)
```

### 4. UI

```bash
cd packages/ui
cp .env.example .env
yarn dev                        # http://localhost:3200
```

## 🧪 Tests

Unit tests compile and run **without any `.env` or database**:

```bash
yarn workspace api test
yarn workspace ui test --run
```

CI runs the same build + test matrix on Node 20 — see
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## 🚢 Deploying

Both packages ship a `Dockerfile`:

- [`packages/api/Dockerfile`](packages/api/Dockerfile) builds the NestJS
  service. Its entrypoint can load configuration from AWS Secrets Manager when
  `AWS_SECRETS_MANAGER_ARN` is set; otherwise it reads plain environment
  variables. Run database migrations (`yarn prisma migrate deploy`) before (or
  as an init step alongside) the service.
- [`packages/ui/Dockerfile`](packages/ui/Dockerfile) builds the static frontend
  (it bakes `VITE_BACKEND_API_URL` and `VITE_RECAPTCHA_SITEKEY` at build time)
  and emits the assets to a `scratch` image you can sync to any static host.

Provide configuration through environment variables / your secret store — see
[`packages/api/.env.example`](packages/api/.env.example). Never commit real
secrets; `.env` is gitignored.

## 🔒 Security

The oracle holds a signing key that authorises bridge operations, so treat its
configuration with care:

- Use **AWS KMS** in production (set `AWS_KMS_KEY_ID`, leave
  `EVM_PRIVATE_KEY_OVERRIDE` unset). `EVM_PRIVATE_KEY_OVERRIDE` is for local
  development only.
- The unauthenticated `oracle/*-confirm` and `oracle/out-start` endpoints only
  reflect/advance state that is already backed by on-chain reality; the signed
  `summon` payloads are bound to the original depositor's account, so they
  cannot be used to redirect funds. The real value-security boundary is the
  on-chain portal contract.
- `oracle/in-start` is gated by a per-account nonce + wallet signature, and
  nonce issuance is gated by Google reCAPTCHA. CORS is currently open
  (`app.enableCors()`); restrict it to known origins and add rate-limiting
  before exposing the API publicly.

### Reporting a vulnerability

Please **do not** open a public issue for security problems. Use GitHub's
[private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
on this repository (**Security → Report a vulnerability**).

## 📄 License

[PolyForm Noncommercial License 1.0.0](LICENSE). Copyright © Moonsama
contributors.

This is a **source-available, noncommercial** license: you may read, run,
modify, and share the code for any noncommercial purpose (including personal,
research, educational, and other noncommercial-organization use), but
**commercial use is not permitted**. It is *not* an OSI-approved open-source
license. See the [LICENSE](LICENSE) for the exact terms.

The AWS KMS signer under
[`packages/api/src/aws-kms`](packages/api/src/aws-kms) is adapted for ethers v6
from widely-shared, MIT-licensed community examples for signing Ethereum
transactions with AWS KMS; see the attribution comment at the top of
[`AwsKmsSigner.ts`](packages/api/src/aws-kms/AwsKmsSigner.ts).
