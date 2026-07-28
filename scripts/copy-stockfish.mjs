import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const sourceRoot = join(projectRoot, "node_modules", "stockfish", "bin");
const outputRoot = join(projectRoot, "client", "public", "stockfish");

async function filesRecursively(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await filesRecursively(path)));
    else files.push(path);
  }
  return files;
}

await mkdir(outputRoot, { recursive: true });
await copyFile(
  join(dirname(sourceRoot), "Copying.txt"),
  join(outputRoot, "COPYING.txt")
);
const files = await filesRecursively(sourceRoot);
const scripts = files
  .filter((file) => /stockfish.*lite.*single.*\.js$/i.test(file))
  .sort((a, b) => a.length - b.length);
const engineScript =
  scripts.find((file) => /stockfish-18/i.test(file)) ??
  scripts[0] ??
  files.find((file) => /stockfish.*single.*\.js$/i.test(file));

if (!engineScript) {
  throw new Error("No browser-compatible Stockfish single-thread script found.");
}

const scriptName = relative(sourceRoot, engineScript).replaceAll("\\", "/");
const stem = engineScript.replace(/\.js$/i, "");
const companions = files.filter(
  (file) =>
    file === engineScript ||
    (file.startsWith(stem) && /\.(wasm|nnue)$/i.test(file))
);

for (const file of companions) {
  const target = join(outputRoot, relative(sourceRoot, file));
  await mkdir(dirname(target), { recursive: true });
  await copyFile(file, target);
}

await writeFile(
  join(outputRoot, "engine-manifest.json"),
  JSON.stringify({ script: `/stockfish/${scriptName}` }, null, 2),
  "utf8"
);

console.log(`Prepared Stockfish worker: ${scriptName}`);
