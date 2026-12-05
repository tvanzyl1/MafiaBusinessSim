import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const output = "dist";
const html = readFileSync(join(output, "index.html"), "utf8");
const version = JSON.parse(readFileSync(join(output, "version.json"), "utf8"));
const assetNames = readdirSync(join(output, "assets"));

if (!html.includes('src="./assets/') || !html.includes('href="./assets/')) {
  throw new Error(
    "Built HTML must reference assets with relative paths for project subpath hosting.",
  );
}

if (!assetNames.some((name) => /^index-[\w-]+\.js$/.test(name))) {
  throw new Error("Expected a content-hashed JavaScript entry asset.");
}

if (!assetNames.some((name) => /^index-[\w-]+\.css$/.test(name))) {
  throw new Error("Expected a content-hashed CSS asset.");
}

if (
  !/^\d+\.\d+\.\d+$/.test(version.appVersion) ||
  !version.buildId ||
  version.schemaVersion !== 6
) {
  throw new Error(
    "version.json must contain valid app, build and schema versions.",
  );
}

console.log(
  "Build output has relative hashed JS/CSS assets and valid version metadata.",
);
