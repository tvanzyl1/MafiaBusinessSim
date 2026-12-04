import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const origin = "http://127.0.0.1:4173";
const preview = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--strictPort",
  ],
  { stdio: "inherit" },
);
let previewError;
preview.once("error", (error) => (previewError = error));
let playwright;
let exitCode = 1;

try {
  await waitForPreview(preview, origin, () => previewError);
  playwright = spawn(
    process.execPath,
    ["node_modules/playwright/cli.js", "test", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: process.env,
    },
  );
  exitCode = await waitForExit(playwright);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  await stopProcess(playwright);
  await stopProcess(preview);
}

process.exitCode = exitCode;

async function waitForPreview(processHandle, url, getSpawnError) {
  const deadline = Date.now() + 15_000;
  let lastError;
  while (Date.now() < deadline) {
    if (getSpawnError())
      throw new Error(
        `Could not start Vite preview: ${String(getSpawnError())}`,
      );
    if (processHandle.exitCode !== null || processHandle.signalCode !== null)
      throw new Error(
        `Vite preview exited early with code ${processHandle.exitCode ?? processHandle.signalCode}.`,
      );
    try {
      const response = await fetch(url);
      if (response.ok) {
        await response.body?.cancel();
        return;
      }
      lastError = new Error(`Vite preview returned HTTP ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(
    `Vite preview did not become available at ${url}: ${String(lastError)}`,
  );
}

function waitForExit(processHandle) {
  if (processHandle.exitCode !== null || processHandle.signalCode !== null)
    return Promise.resolve(processHandle.exitCode ?? 1);
  return new Promise((resolve, reject) => {
    processHandle.once("error", reject);
    processHandle.once("exit", (code, signal) => {
      resolve(code ?? (signal ? 1 : 0));
    });
  });
}

async function stopProcess(processHandle) {
  if (
    !processHandle ||
    processHandle.exitCode !== null ||
    processHandle.signalCode !== null
  )
    return;
  const exited = waitForExit(processHandle);
  processHandle.kill("SIGTERM");
  await Promise.race([exited, delay(5_000)]);
  if (processHandle.exitCode === null && processHandle.signalCode === null)
    processHandle.kill("SIGKILL");
}
