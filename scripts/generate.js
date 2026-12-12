// Generates the backend in ./output with the KeshavSoft JSON API Builder stages.
//
// Why not just run `json-api-builder-orchestrator`? Its latest npm release (1.2.3) imports
// named exports ({ createFiles }, ...) that the current stage packages no longer provide,
// so it fails on start. This script runs the stages in the same order and with the same
// arguments as the orchestrator's v3 on GitHub (src/v3/index.js), which matches the current
// stages. The route templates in input/source-of-truth/templates come from that repo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import createFolders from "json-api-builder-create-folders";
import createFiles from "json-api-builder-create-files";
import insertContent from "json-api-builder-insert-content";
import hookRoutes from "json-api-builder-alter-content";
import buildApp from "json-api-builder-create-app";
import { createFileSyncEndpoint, createEndpoints } from "json-api-builder-create-endpoints";

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = path.join(clientRoot, "output");
const sourceRoot = path.join(clientRoot, "input", "source-of-truth");
const templatePath = path.join(sourceRoot, "templates");
const tree = JSON.parse(fs.readFileSync(path.join(sourceRoot, "tree.json"), "utf8"));

// createEndpoints copies input/data over output/data, which would wipe saved appointments.
// Keep the live data file and put it back afterwards.
const liveData = path.join(outputRoot, "data", "appointments.json");
const savedData = fs.existsSync(liveData) ? fs.readFileSync(liveData) : null;

createFolders({ tree, outputRoot });                  // 1. folder tree       output/api/v1/appointments
createFiles({ tree, outputRoot });                    // 2. empty route files routes.js, end-points.js
insertContent({ tree, outputRoot, templatePath });    // 3. Hono router code from the ESTree templates
hookRoutes({ tree, outputRoot, sourceRoot });         // 4. mount children:   /api -> /v1 -> /appointments
buildApp({ clientRoot, outputRoot });                 // 5. output/app.js:    static ./public + /api + server
createFileSyncEndpoint({ clientRoot, outputRoot });   // 6a. /fs strategy (not configured in api.json, so skipped)
createEndpoints({ clientRoot, outputRoot });          // 6b. CRUD handlers over data/appointments.json

if (savedData) fs.writeFileSync(liveData, savedData);

console.log(`Backend generated in ${outputRoot}${savedData ? " (existing appointments kept)" : ""}`);
