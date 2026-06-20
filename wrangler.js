#!/usr/bin/env node
/**
 * Automatic Wrangler wrapper (Suggestion 1)
 *
 * Runs type generation before delegating to wrangler.
 * Use this instead of the raw `wrangler` command.
 *
 * Usage:
 *   node scripts/wrangler.js dev
 *   node scripts/wrangler.js deploy
 *   node scripts/wrangler.js deploy --env production
 *
 * Recommended in package.json:
 *   "dev": "node scripts/wrangler.js dev",
 *   "deploy": "node scripts/wrangler.js deploy"
 *
 * Flags:
 *   --no-types          Skip type generation for this run
 *
 * The wrapper will:
 *   - Automatically call the type generator before most commands
 *   - Skip generation for `wrangler types` (to avoid loops)
 *   - Forward --env and --config when possible
 */

import { spawn } from "node:child_process";
import { resolve } from "node:path";

const rawArgs = process.argv.slice(2);
const skipTypes = rawArgs.includes("--no-types");
const filteredArgs = rawArgs.filter(a => a !== "--no-types");

// Simple flag extraction (no full parser to keep deps zero)
function getFlagValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  // Support --env=foo style
  const eq = args.find(a => a.startsWith(`${flag}=`));
  if (eq) return eq.split("=")[1];
  return undefined;
}

async function generateTypesIfNeeded() {
  if (skipTypes) {
    console.log("⏭️  Skipping type generation (--no-types)");
    return;
  }

  // Find the first non-flag argument as subcommand
  const subcommand = filteredArgs.find(a => !a.startsWith('-')) || "";

  // Don't run our type generation if the user is explicitly calling `wrangler types`
  if (subcommand === "types") {
    return;
  }

  const env = getFlagValue(rawArgs, "--env");
  const config = getFlagValue(rawArgs, "--config");
  const outPath = getFlagValue(rawArgs, "--out") || getFlagValue(rawArgs, "--output");
  let includeRuntime;
  if (rawArgs.includes("--include-runtime")) includeRuntime = true;
  if (rawArgs.includes("--no-include-runtime")) includeRuntime = false;

  try {
    const { generateTypes } = await import("./generate-types.js");
    await generateTypes({
      env,
      config,
      outputPath: outPath,
      includeRuntime,
      quiet: false,
    });
    console.log(""); // spacing
  } catch (err) {
    console.error("❌ Failed to generate types:", err.message || err);
    console.error("   You can skip with --no-types or fix your config.");
    process.exit(1);
  }
}

async function runWrangler() {
  const localWrangler = resolve(process.cwd(), "node_modules/.bin/wrangler");

  let wranglerCmd;
  let useShell = false;
  let finalArgs = [...filteredArgs];

  if (process.platform === "win32") {
    wranglerCmd = "wrangler.cmd";
    useShell = true;
  } else {
    try {
      const fs = await import("node:fs");
      if (fs.existsSync(localWrangler)) {
        wranglerCmd = localWrangler;
      } else {
        wranglerCmd = "npx";
        finalArgs = ["wrangler", ...finalArgs];
      }
    } catch {
      wranglerCmd = "npx";
      finalArgs = ["wrangler", ...finalArgs];
    }
  }

  console.log(`▶️  Running: ${wranglerCmd} ${finalArgs.join(" ")}\n`);

  const child = spawn(wranglerCmd, finalArgs, {
    stdio: "inherit",
    shell: useShell,
  });

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

async function main() {
  await generateTypesIfNeeded();
  await runWrangler();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
