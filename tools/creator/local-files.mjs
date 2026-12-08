import path from "node:path";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, rename, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
const repo = fileURLToPath(new URL("../../", import.meta.url));
const packaged = path.join(repo, "plugins/recite/runtime/packages");
const runtime = existsSync(packaged) ? packaged : path.join(repo, "packages");
export const loadRuntime = (file) =>
  import(pathToFileURL(path.join(runtime, file)));
export const { checkedProjectRoot, hashFile, ensureDirectory } =
  await loadRuntime("recite-client/src/store.mjs");
export const isMain = (url) =>
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === url;
export async function writeShareFolder(project, label, documents) {
  const root = await checkedProjectRoot(project);
  const parent = await ensureDirectory(root, "recite-share");
  const staging = await mkdtemp(path.join(parent, ".preparing-"));
  const destination = path.join(
    parent,
    label + "-" + path.basename(staging).slice(-6),
  );
  try {
    for (const [name, value] of Object.entries(documents)) {
      await writeFile(
        path.join(staging, name),
        typeof value === "string"
          ? value
          : JSON.stringify(value, null, 2) + "\n",
        { flag: "wx" },
      );
    }
    await rename(staging, destination);
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
  return destination;
}
