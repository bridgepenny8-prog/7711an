#!/usr/bin/env node
/**
 * Small test harness for generate-types.js
 *
 * Run with:
 *   node scripts/test-generate-types.js
 *
 * This exercises the programmatic API with various options and verifies output.
 * It also tests that the wrapper (wrangler.js) triggers type generation.
 */

import { generateTypes } from "./generate-types.js";
import { mkdtemp, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve as pathResolve } from "node:path";
import assert from "node:assert/strict";

async function runTest() {
  console.log("🧪 Running small test harness for generate-types...\n");

  const originalCwd = process.cwd();

  // The resolution in generate-types.js uses process.cwd() to find 'wrangler'.
  // We temporarily switch into the worker/ directory (which has node_modules/wrangler).
  process.chdir("worker");

  const tmpDir = await mkdtemp(join(tmpdir(), "wrangler-types-test-"));
  const configPath = join(tmpDir, "wrangler.jsonc");
  const outputPath = join(tmpDir, "worker-configuration.d.ts");

  try {
    // Sample config with many Wrangler bindings (similar to the one in worker/wrangler.jsonc)
    const sampleConfig = {
      name: "test-worker",
      main: "src/index.ts",
      compatibility_date: "2026-06-20",
      vars: {
        ENVIRONMENT: "test",
      },
      kv_namespaces: [{ binding: "CACHE", id: "fake-kv" }],
      d1_databases: [{ binding: "DB", database_name: "test-db", database_id: "fake-d1" }],
      r2_buckets: [{ binding: "ASSETS", bucket_name: "test-bucket" }],
      queues: {
        producers: [{ binding: "MY_QUEUE", queue: "test-queue" }],
      },
      durable_objects: {
        bindings: [{ name: "MY_DO", class_name: "MyDO", script_name: "test-worker" }],
      },
      ai: {
        binding: "AI"
      },
      vectorize: [
        {
          binding: "MY_INDEX",
          index_name: "my-index"
        }
      ],
      env: {
        production: {
          vars: { ENVIRONMENT: "production" },
        },
      },
    };

    await writeFile(configPath, JSON.stringify(sampleConfig, null, 2));

    // Test 1: Basic generation with explicit config + outputPath
    console.log("  • Test 1: Basic generation");
    await generateTypes({
      config: configPath,
      outputPath,
      quiet: true,
    });

    const generated = await readFile(outputPath, "utf8");

    assert.ok(generated.includes("interface Env"), "Should contain Env interface");
    assert.ok(generated.includes("CACHE"), "Should have CACHE binding");
    assert.ok(generated.includes("ASSETS"), "Should have R2 ASSETS binding");
    assert.ok(generated.includes("MY_QUEUE"), "Should have Queue binding");
    assert.ok(generated.includes("MY_DO"), "Should have Durable Object binding");
    assert.ok(generated.includes("ENVIRONMENT"), "Should have var");

    console.log("    ✅ Basic generation works");

    // Test 2: With specific env
    console.log("  • Test 2: Env-specific generation");
    const envOutput = join(tmpDir, "prod-types.d.ts");
    await generateTypes({
      config: configPath,
      env: "production",
      outputPath: envOutput,
      quiet: true,
    });

    const envGenerated = await readFile(envOutput, "utf8");
    assert.ok(envGenerated.includes("ProductionEnv") || envGenerated.includes("env:"), "Should reference production env");
    console.log("    ✅ Env-specific generation works");

    // Test 3: With includeRuntime option
    console.log("  • Test 3: With includeRuntime");
    const runtimeOutput = join(tmpDir, "with-runtime.d.ts");
    await generateTypes({
      config: configPath,
      outputPath: runtimeOutput,
      includeRuntime: true,
      quiet: true,
    });

    const runtimeContent = await readFile(runtimeOutput, "utf8");
    // When runtime is included, the file is significantly larger
    assert.ok(runtimeContent.length > generated.length, "Runtime version should be larger");
    console.log("    ✅ includeRuntime option respected");

    // Test 4: Test the wrapper script also triggers generation
    console.log("  • Test 4: Wrapper script");
    // Remove the file to force regeneration
    const wrapperTypesFile = join(process.cwd(), "worker-configuration.d.ts");
    await rm(wrapperTypesFile, { force: true });

    const { spawn } = await import("node:child_process");
    const wrapperScript = pathResolve(originalCwd, "scripts", "wrangler.js");

    // Spawn the wrapper but kill it quickly after generation should have happened.
    // The generation runs before the actual wrangler spawn.
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [wrapperScript, "help"], {
        cwd: process.cwd(),
        stdio: "ignore",
      });
      // Give it a short time for generation to complete (before wrangler runs)
      setTimeout(() => {
        child.kill("SIGTERM");
        stat(wrapperTypesFile)
          .then(() => {
            console.log("    ✅ Wrapper triggered type generation");
            resolve();
          })
          .catch(() => reject(new Error("Wrapper did not generate the types file")));
      }, 1500);
      child.on("error", reject);
    });

    console.log("\n✅ All tests passed!");

  } catch (err) {
    console.error("\n❌ Test failed:");
    console.error(err);
    process.exit(1);
  } finally {
    // Cleanup + restore original working directory
    await rm(tmpDir, { recursive: true, force: true });
    process.chdir(originalCwd);
  }
}

runTest();