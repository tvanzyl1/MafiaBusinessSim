import assert from "node:assert/strict";
import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve("dist");
const projectPath = "/MafiaBusinessSim/";
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  if (pathname === projectPath.slice(0, -1)) {
    response.writeHead(308, { location: projectPath });
    response.end();
    return;
  }
  if (!pathname.startsWith(projectPath)) {
    response.writeHead(404).end();
    return;
  }

  let relativePath;
  try {
    relativePath = decodeURIComponent(pathname.slice(projectPath.length));
  } catch {
    response.writeHead(400).end();
    return;
  }
  const requested = resolve(root, relativePath || "index.html");
  if (requested !== root && !requested.startsWith(`${root}${sep}`)) {
    response.writeHead(400).end();
    return;
  }
  const file = existsSync(requested) ? requested : resolve(root, "index.html");
  response.setHeader(
    "content-type",
    contentTypes[extname(file)] ?? "application/octet-stream",
  );
  createReadStream(file).pipe(response);
});

let browser;
try {
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const pageErrors = [];
  const failedResponses = [];
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto(`${origin}${projectPath}`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Choose your profile" }).waitFor();
  const manifest = await page.evaluate(async () => {
    const response = await fetch(
      new URL("version.json", globalThis.location.href),
      { cache: "no-store" },
    );
    if (!response.ok)
      throw new Error(`version.json returned ${response.status}`);
    return response.json();
  });
  const pageDetails = await page.evaluate(() => ({
    assetUrls: [
      ...[...globalThis.document.scripts].map((script) => script.src),
      ...[
        ...globalThis.document.querySelectorAll('link[rel="stylesheet"]'),
      ].map((link) => link.href),
    ],
    pageWidth: globalThis.document.documentElement.scrollWidth,
    viewportWidth: globalThis.window.innerWidth,
    footer: globalThis.document.body.innerText.slice(-400),
  }));

  assert.equal(manifest.appVersion, "1.0.0");
  assert.equal(manifest.schemaVersion, 15);
  assert(manifest.buildId, "version.json must include a build ID");
  assert(
    pageDetails.assetUrls.length >= 2 &&
      pageDetails.assetUrls.every((url) =>
        new URL(url).pathname.startsWith(projectPath),
      ),
    "JavaScript and CSS assets must resolve under the GitHub Pages project path",
  );
  assert(
    pageDetails.footer.includes(
      `APP 1.0.0 · BUILD ${manifest.buildId} · SCHEMA 15`,
    ),
    "The running app must display the manifest-matched release versions",
  );
  assert(pageDetails.pageWidth <= pageDetails.viewportWidth);
  assert.deepEqual(failedResponses, []);
  assert.deepEqual(pageErrors, []);
  console.log(
    `Project-path smoke passed at ${projectPath}: app ${manifest.appVersion}, build ${manifest.buildId}, schema ${manifest.schemaVersion}; no failed assets, console errors, or 320 px overflow.`,
  );
} finally {
  await browser?.close();
  await new Promise((resolveClose, rejectClose) =>
    server.close((error) => (error ? rejectClose(error) : resolveClose())),
  );
}
