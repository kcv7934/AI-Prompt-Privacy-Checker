import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(projectRoot, "dist");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(path.join(projectRoot, "extension"), path.join(dist, "extension"), { recursive: true });
await cp(path.join(projectRoot, "demo"), path.join(dist, "demo"), { recursive: true });
console.log(`Built unpacked extension and demo in ${dist}`);

