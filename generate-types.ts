#!/usr/bin/env tsx
/**
 * Generate Cloudflare Worker types programmatically (supports multiple environments).
 * Uses Wrangler's experimental_generateTypes API.
 *
 * Recommended way to run:
 *   npx tsx scripts/generate-types.ts
 *   npx tsx scripts/generate-types.ts --all
 *
 * Or add to package.json:
 *   "types": "tsx scripts/generate-types.ts",
 *   "types:all": "tsx scripts/generate-types.ts --all"
 *
 * You only need:
 *   npm install -D wrangler tsx
 */

import { experimental_generateTypes } from "wrangler";
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/**
 * ============================================
 * MULTI-ENVIRONMENT CONFIGURATION (THIRD OPTION)
 * ============================================
 * Define all environments you want types for.
 */
const ENVIRONMENTS = [
  {
    env: undefined,           // default / development
    interfaceName: "Env",
    file: "worker-configuration.d.ts",
  },
  {
    env: "production",
    interfaceName: "ProductionEnv",
    file: "worker-configuration.production.d.ts",
  },
  {
    env: "preview",
    interfaceName: "PreviewEnv",
    file: "worker-configuration.preview.d.ts",
  },
  // Add more:
  // { env: "staging", interfaceName: "StagingEnv", file: "worker-configuration.staging.d.ts" },
];

const DEFAULT_CONFIG = "wrangler.jsonc";

/**
 * Generate types for one environment.
 */
async function generateTypes(options: any = {}) {
  const {
    config = DEFAULT_CONFIG,
    env,
    includeEnv = true,
    includeRuntime = true,
    envInterface = "Env",
    outputPath = "worker-configuration.d.ts",
    strictVars = true,
  } = options;

  console.log(`🔧 Generating types${env ? ` for env "${env}"` : ""}...`);

  const result = await experimental_generateTypes({
    config,
    env,
    includeEnv,
    includeRuntime,
    envInterface,
    path: outputPath,
    strictVars,
  });

  const fullPath = resolve(process.cwd(), outputPath);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, result.content, "utf-8");

  console.log(`✅ Generated: ${fullPath}`);
  console.log(`   content length: ${result.content.length} chars`);
  if (result.env) console.log("   • Env + bindings: included");
  if (result.runtime) console.log("   • Runtime types: included");

  return result;
}

/**
 * Generate types for ALL environments defined in ENVIRONMENTS.
 * This fulfills the "third option" request.
 */
async function generateAllEnvironments() {
  console.log(`🚀 Generating types for ${ENVIRONMENTS.length} environments...\n`);

  const results = [];

  for (const envDef of ENVIRONMENTS) {
    const result = await generateTypes({
      config: DEFAULT_CONFIG,
      env: envDef.env,
      envInterface: envDef.interfaceName,
      outputPath: envDef.file,
      includeEnv: true,
      includeRuntime: true,
    });
    results.push(result);
    console.log(""); // blank line between envs
  }

  console.log("🎉 Successfully generated types for all environments!");
  return results;
}

// CLI entrypoint
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const runAll = args.includes("--all") || args.includes("-a");

  const runner = runAll ? generateAllEnvironments() : generateTypes();

  runner.catch((err) => {
    console.error("❌ Type generation failed:");
    console.error(err);
    process.exit(1);
  });
}

export { generateTypes, generateAllEnvironments, ENVIRONMENTS };
