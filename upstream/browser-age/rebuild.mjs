import { cp, mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"

const root = dirname(fileURLToPath(import.meta.url))
const esbuild = process.env.ESBUILD || "esbuild"
if (execFileSync(esbuild, ["--version"], { encoding: "utf8" }).trim() !== "0.27.2") {
  throw new Error("Use esbuild 0.27.2")
}
const temp = await mkdtemp(join(tmpdir(), "enclave-age-build-"))
try {
  await cp(join(root, "source/typage"), temp, { recursive: true })
  await cp(join(root, "source/packages"), join(temp, "node_modules"), { recursive: true })
  execFileSync(esbuild, ["browser-entry.ts", "--bundle", "--platform=browser", "--format=esm",
    "--target=es2023", "--legal-comments=inline", "--outfile=age-engine.mjs"], { cwd: temp, stdio: "inherit" })
  const generated = await readFile(join(temp, "age-engine.mjs"))
  const checkedIn = await readFile(join(root, "age-engine.mjs"))
  if (!generated.equals(checkedIn)) throw new Error("Browser age bundle differs from local source rebuild")
  console.log("Browser age engine reproduced byte-for-byte")
} finally {
  await rm(temp, { recursive: true, force: true })
}
