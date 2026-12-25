# sama-router UI

React + Vite frontend for [sama-router](../../README.md) — the UI for initiating
and tracking cross-chain token transfers.

Built with React 18, Vite, Chakra UI, Redux Toolkit (RTK Query), and
wagmi / viem + Reown AppKit for wallet connectivity.

## Scripts

- `yarn dev` / `yarn start` — start the dev server on http://localhost:3200
- `yarn build` — type-check and build for production (output in `build/`)
- `yarn preview` — preview the production build locally
- `yarn test` — run the Vitest test suite (`yarn test --run` for a single pass)
- `yarn lint` / `yarn type-check` — lint / type-check
- `yarn generate` — regenerate the RTK Query API hooks from the running API's
  OpenAPI schema (see `openapi-config.json`)

## Configuration

Copy `.env.example` to `.env`:

| Variable | Description |
|---|---|
| `VITE_BACKEND_API_URL` | Base URL of the sama-router API (e.g. `http://localhost:3230/api/v1`). |
| `VITE_RECAPTCHA_SITEKEY` | Google reCAPTCHA **site** key (the example uses Google's public test key). |

These are read at build time; the production Docker image takes them as build
args.

## License

[PolyForm Noncommercial License 1.0.0](../../LICENSE) — source-available,
noncommercial use only.
