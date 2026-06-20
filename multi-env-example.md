# Using Types from Multiple Environments

After running `npm run types:all`, you will have several declaration files.

## Example usage in your Worker code

```ts
import type { Env, ProductionEnv, PreviewEnv } from "./worker-configuration";

// Default export for local/dev
export default {
  async fetch(request: Request, env: Env) {
    return new Response("Hello from dev!");
  },
} satisfies ExportedHandler<Env>;

// You can also export environment-specific handlers if needed
export const productionHandler = {
  async fetch(request: Request, env: ProductionEnv) {
    // Production-only typed bindings here
    console.log("Running in production");
  },
} satisfies ExportedHandler<ProductionEnv>;
```

## In wrangler.jsonc you can target different envs

```jsonc
{
  "env": {
    "production": {
      "name": "my-worker-prod",
      "vars": { "ENVIRONMENT": "production" }
    },
    "preview": {
      "name": "my-worker-preview"
    }
  }
}
```

Then:

```bash
wrangler deploy --env production
wrangler deploy --env preview
```

The correct `.d.ts` file will give you accurate `Env` types for each environment.
