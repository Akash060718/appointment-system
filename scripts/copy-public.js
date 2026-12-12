// Copies the hand-written frontend (./public) into the generated backend (./output/public).
// The app.js produced by json-api-builder-create-app serves static files from "./public",
// relative to the folder it is started in (output/).
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "public");
const to = path.join(root, "output", "public");

if (!existsSync(path.join(root, "output", "app.js"))) {
  console.error("output/app.js not found. Run `npm run generate` first.");
  process.exit(1);
}

cpSync(from, to, { recursive: true });
console.log(`Copied ${from} -> ${to}`);
