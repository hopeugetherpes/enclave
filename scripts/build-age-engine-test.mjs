// Maintenance only: generate a local, self-contained adapter test page.
// node scripts/build-age-engine-test.mjs /path/to/esbuild /tmp/age-engine-test.html
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

const [esbuild, output] = process.argv.slice(2)
if (!esbuild || !output) throw new Error("Specify an existing esbuild executable and output HTML path")
const input = fileURLToPath(new URL("./age-engine-browser-harness.mjs", import.meta.url))
const script = execFileSync(resolve(esbuild), [input, "--bundle", "--platform=browser", "--format=iife", "--target=es2023"], { maxBuffer: 8 * 1024 * 1024 }).toString().replace(/<\/script/gi, "<\\/script")
const digest = createHash("sha256").update(script).digest("base64")
writeFileSync(resolve(output), `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; connect-src 'none'"><title>Enclave age engine test</title><body style="font:18px monospace"><pre id="results"></pre><script>${script}</script>`, { flag: "wx" })
console.log("Created standalone synthetic test page: " + resolve(output))
