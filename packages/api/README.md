# sama-router API

NestJS oracle service for [sama-router](../../README.md). It signs the payloads
that authorise cross-chain bridge operations and tracks each transfer's
lifecycle.

## Modules

| Module | Responsibility |
|---|---|
| `oracle` | Signs `enrapture` (deposit) and `summon` (mint) payloads; drives the in/out start & confirm flow. |
| `nonce` | Issues per-account nonces and verifies wallet signatures. |
| `captcha` | Verifies Google reCAPTCHA tokens (gates nonce issuance). |
| `aws-kms` | Signing via AWS KMS (production) or a local private key (development). |
| `cron` | Background patrols that confirm pending transfers and update gas prices. |
| `prisma` | Database access (PostgreSQL via Prisma). |

## Development

```bash
cp .env.example .env            # throwaway key + Google reCAPTCHA test keys
# set DATABASE_URL to your Postgres instance
yarn prisma migrate deploy      # apply schema
yarn ts-node -r tsconfig-paths/register scripts/seed.ts   # optional baseline data
yarn start:dev                  # http://localhost:3230, Swagger at /api/v1/docs
```

## Configuration

See [`.env.example`](.env.example). Key variables:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. |
| `EVM_PRIVATE_KEY_OVERRIDE` | Local signing key — **development only**. |
| `AWS_KMS_KEY_ID` (+ AWS creds/region) | KMS signing key — **production**. Used when `EVM_PRIVATE_KEY_OVERRIDE` is unset. |
| `RECAPTCHA_SITEKEY` / `RECAPTCHA_SECRETKEY` | Google reCAPTCHA keys. |
| `PORT` | HTTP port (default 3230). |

## Tests

```bash
yarn test          # unit tests — no .env or database required
yarn test:cov      # with coverage
```

## Scripts

[`scripts/`](scripts) contains operational utilities (seeding, dev DB setup, and
maintenance jobs for reconciling/ejecting stuck transfers). They read all
configuration from `.env` / the database.

## License

[PolyForm Noncommercial License 1.0.0](../../LICENSE) — source-available,
noncommercial use only.
