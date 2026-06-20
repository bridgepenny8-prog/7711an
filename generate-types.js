#!/usr/bin/env node
/**
 * Generate Cloudflare Worker types programmatically using Wrangler's experimental_generateTypes.
 *
 * This powers the automatic wrapper (scripts/wrangler.js).
 *
 * Usage examples:
 *   node scripts/generate-types.js
 *   node scripts/generate-types.js --env production
 *   node scripts/generate-types.js --config wrangler.toml --out my-env.d.ts
 *   node scripts/generate-types.js --all --include-runtime
 */

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import fs from "node:fs";

// We resolve 'wrangler' lazily inside generateTypes() so that the current working
// directory at the time of the call is respected (important for the wrapper and test harness).
let _experimental_generateTypes;

async function getExperimentalGenerateTypes() {
  if (_experimental_generateTypes) return _experimental_generateTypes;

  const require = createRequire(import.meta.url);
  let wranglerPath;
  try {
    wranglerPath = require.resolve("wrangler", { paths: [process.cwd()] });
  } catch (e) {
    wranglerPath = "wrangler";
  }

  const wrangler = await import(wranglerPath);
  _experimental_generateTypes = wrangler.experimental_generateTypes;

  if (typeof _experimental_generateTypes !== "function") {
    throw new Error("experimental_generateTypes not found in wrangler. The API may have changed or you are using an incompatible version.");
  }

  return _experimental_generateTypes;
}

const CONFIG_CANDIDATES = [
  "wrangler.jsonc",
  "wrangler.json",
  "wrangler.toml",
];

/**
 * Resolve config path.
 * If user provided one, use it.
 * Otherwise try common locations in cwd.
 */
function resolveConfig(userConfig) {
  if (userConfig) return userConfig;

  const cwd = process.cwd();
  for (const candidate of CONFIG_CANDIDATES) {
    const full = resolve(cwd, candidate);
    try {
      if (fs.existsSync(full)) {
        return full;
      }
    } catch {}
  }
  return undefined; // Let Wrangler auto-detect
}

/**
 * Generate types for a single environment.
 */
async function generateTypes(options = {}) {
  const {
    config,
    env,
    includeEnv = true,
    includeRuntime = false,  // Most projects only need Env bindings, not full runtime types. Set to true if needed.
    envInterface,
    outputPath = "worker-configuration.d.ts",
    strictVars = true,
    quiet = false,
  } = options;

  const finalEnvInterface = envInterface ?? (env ? `${env[0].toUpperCase()}${env.slice(1)}Env` : "Env");

  const resolvedConfig = resolveConfig(config);

  const experimental_generateTypes = await getExperimentalGenerateTypes();

  if (!quiet) {
    console.log(`🔧 Generating types${env ? ` for env "${env}"` : ""}...`);
  }

  const result = await experimental_generateTypes({
    config: resolvedConfig,
    env,
    includeEnv,
    includeRuntime,
    envInterface: finalEnvInterface,
    path: outputPath,
    strictVars,
  });

  const fullPath = resolve(process.cwd(), outputPath);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, result.content, "utf-8");

  if (!quiet) {
    console.log(`✅ Written: ${fullPath}`);
  }
  return result;
}

/**
 * Multi-env helper (advanced - used when --all is passed).
 * You can customize the list below.
 */
const MULTI_ENVS = [
  { env: undefined, interfaceName: "Env", file: "worker-configuration.d.ts" },
  { env: "production", interfaceName: "ProductionEnv", file: "worker-configuration.production.d.ts" },
  { env: "preview", interfaceName: "PreviewEnv", file: "worker-configuration.preview.d.ts" },
];

async function generateAllEnvironments() {
  console.log(`🚀 Generating types for ${MULTI_ENVS.length} environments...\n`);

  const results = [];

  for (const e of MULTI_ENVS) {
    const result = await generateTypes({
      // Let it auto-detect config for each
      env: e.env,
      envInterface: e.interfaceName,
      outputPath: e.file,
    });
    results.push(result);
    console.log("");
  }

  console.log("🎉 Done generating all environments.");
  return results;
}

// Very lightweight arg parsing for the common cases
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--all" || arg === "-a") {
      args.all = true;
    } else if (arg === "--env") {
      args.env = argv[++i];
    } else if (arg.startsWith("--env=")) {
      args.env = arg.split("=")[1];
    } else if (arg === "--config") {
      args.config = argv[++i];
    } else if (arg.startsWith("--config=")) {
      args.config = arg.split("=")[1];
    } else if (arg === "--out" || arg === "--output") {
      args.outputPath = argv[++i];
    } else if (arg.startsWith("--out=") || arg.startsWith("--output=")) {
      args.outputPath = arg.split("=")[1];
    } else if (arg === "--include-runtime") {
      args.includeRuntime = true;
    } else if (arg === "--no-include-runtime") {
      args.includeRuntime = false;
    }
  }
  return args;
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const cliArgs = parseArgs(process.argv.slice(2));
  const generateAll = cliArgs.all;

  const run = async () => {
    if (generateAll) {
      await generateAllEnvironments();
    } else {
      await generateTypes({
        env: cliArgs.env,
        config: cliArgs.config,
        outputPath: cliArgs.outputPath,
        includeRuntime: cliArgs.includeRuntime,
      });
    }
  };

  run().catch((err) => {
    console.error("❌ Type generation failed");
    console.error(err);
    process.exit(1);
  });
}

export { generateTypes, generateAllEnvironments };
