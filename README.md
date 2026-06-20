# Stable Multi-Environment Types (Maximum Stability)

For **maximum stability**, use only the official Wrangler CLI. No experimental APIs.

This setup uses **separate config files** (`wrangler.toml`, `wrangler.preview.toml`, `wrangler.production.toml`) so each environment can have completely different resources without inheritance issues.

## Recommended Root Setup

See the updated `package.json.example` in the root for scripts that work from the project root (no `cd` required):

```json
{
  "scripts": {
    "types": "wrangler types --config worker/wrangler.toml",
    "types:preview": "wrangler types --config worker/wrangler.preview.toml --out worker/worker-configuration.preview.d.ts",
    "types:production": "wrangler types --config worker/wrangler.production.toml --out worker/worker-configuration.production.d.ts",
    "types:all": "npm run types && npm run types:preview && npm run types:production",

    "dev": "wrangler dev --config worker/wrangler.toml",
    "deploy": "wrangler deploy --config worker/wrangler.toml",
    "deploy:preview": "wrangler deploy --config worker/wrangler.preview.toml",
    "deploy:production": "wrangler deploy --config worker/wrangler.production.toml"
  },
  "devDependencies": {
    "wrangler": "^4.87.0"
  }
}
```

## Worker Example

The `worker/` folder demonstrates the full stable setup with separate `.toml` files.

See `worker/README.md` for the structure, scripts, tsconfig, and usage.

## Running (easiest)

Use the root helper script:

```bash
./cf.sh help
./cf.sh types
./cf.sh dev
./cf.sh deploy:production
```

Or the npm scripts directly from the project root:

```bash
npm run types:all
npm run dev
npm run deploy:production
```

## Why This is Best for Stability

- Uses only documented, stable `wrangler types` CLI.
- Separate config files = no surprises.
- Generated `.d.ts` files are committed (standard practice).
- Works great from root or inside the worker subdir.

The older experimental scripts in `scripts/` (generate-types.js, wrangler.js, etc.) are **not recommended** for production use if maximum stability is the goal. They can be removed or kept only for reference.