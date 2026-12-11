import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const projectDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const outputDirectory = join(projectDirectory, "out")

async function findHostedHtml(directory) {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await findHostedHtml(path))
    if (entry.isFile() && entry.name.endsWith(".html") && entry.name !== "enclave.html") files.push(path)
  }
  return files
}

for (const path of await findHostedHtml(outputDirectory)) {
  const html = await readFile(path, "utf8")
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1]
  if (!policy || !policy.includes("connect-src 'none'") || policy.includes("'unsafe-eval'")) {
    throw new Error(`${path} does not contain the expected strict hosted CSP`)
  }

  for (const match of html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const hash = `sha256-${createHash("sha256").update(match[1]).digest("base64")}`
    if (!policy.includes(`'${hash}'`)) throw new Error(`${path} does not authorize inline script ${hash}`)
  }
}

const offlinePath = join(outputDirectory, "enclave.html")
const offline = await readFile(offlinePath)
const offlineHtml = offline.toString("utf8")
const offlinePolicy = offlineHtml.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1]
const offlineScriptPolicy = offlinePolicy?.split(";").find(part => part.trim().startsWith("script-src "))
const offlineScriptSources = offlineScriptPolicy?.trim().split(/\s+/).slice(1) ?? []
if (!offlineScriptPolicy || !offlinePolicy.includes("connect-src 'none'") ||
    !offlinePolicy.includes("script-src-attr 'none'") || !offlineScriptPolicy.includes("'wasm-unsafe-eval'") ||
    offlineScriptSources.some(source => source !== "'wasm-unsafe-eval'" && !/^'sha256-[A-Za-z0-9+/]{43}='$/.test(source)) ||
    /(?:^|;)\s*script-src-elem\s/.test(offlinePolicy) ||
    [...offlineHtml.matchAll(/http-equiv="Content-Security-Policy"/gi)].length !== 1) {
  throw new Error("Offline CSP must prohibit arbitrary inline scripts and JavaScript eval")
}
const offlineScripts = [...offlineHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
if (!offlineScripts.length || offlineScripts.some(match => /\bsrc\s*=|application\/x-enclave-chunk/i.test(match[1]))) {
  throw new Error("Offline edition must use embedded literal scripts")
}
for (const match of offlineScripts) {
  const hash = `'sha256-${createHash("sha256").update(match[2].replace(/\r\n?/g, "\n")).digest("base64")}'`
  if (!offlineScriptPolicy.includes(hash)) throw new Error("Offline script missing CSP hash")
}

const expectedChecksum = (await readFile(`${offlinePath}.sha256`, "utf8")).trim().split(/\s+/, 1)[0]
const notices = await readFile(join(projectDirectory, "public/THIRD_PARTY_LICENSES.txt"), "utf8")
if (await readFile(join(outputDirectory, "THIRD_PARTY_LICENSES.txt"), "utf8") !== notices) {
  throw new Error("Hosted third-party license notices were not preserved")
}
if (!offline.toString("utf8").includes(`<!--\n${notices}\n-->`)) {
  throw new Error("Offline third-party license notices were not preserved")
}
const actualChecksum = createHash("sha256").update(offline).digest("hex")
if (actualChecksum !== expectedChecksum) throw new Error("The offline checksum does not match enclave.html")

const vercelConfig = JSON.parse(await readFile(join(projectDirectory, "vercel.json"), "utf8"))
const headers = vercelConfig.headers?.flatMap((entry) => entry.headers ?? []) ?? []
const header = (name) => headers.find((entry) => entry.key.toLowerCase() === name.toLowerCase())?.value
if (!header("Content-Security-Policy")?.includes("connect-src 'none'")) {
  throw new Error("The deployment CSP does not block runtime connections")
}
for (const requiredHeader of [
  "Cross-Origin-Opener-Policy",
  "Cross-Origin-Resource-Policy",
  "Permissions-Policy",
  "Referrer-Policy",
  "Strict-Transport-Security",
  "X-Content-Type-Options",
]) {
  if (!header(requiredHeader)) throw new Error(`Missing deployment header: ${requiredHeader}`)
}

// Check the actual export as well as the Vercel configuration. A config-only
// check would pass even when a non-Vercel publication lost all HTTP headers.
const staticHeaderLines = (await readFile(join(outputDirectory, "_headers"), "utf8"))
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.trimStart().startsWith("#"))
if (staticHeaderLines.shift() !== "/*") throw new Error("Static security headers are not site-wide")
const exportedHeaders = new Map()
for (const line of staticHeaderLines) {
  const match = line.match(/^  ([A-Za-z][A-Za-z0-9-]*): (.+)$/)
  if (!match || exportedHeaders.has(match[1].toLowerCase())) {
    throw new Error("Invalid or duplicate exported security header")
  }
  exportedHeaders.set(match[1].toLowerCase(), match[2])
}
for (const { key, value } of headers) {
  if (exportedHeaders.get(key.toLowerCase()) !== value) {
    throw new Error(`Static export does not preserve the deployment header: ${key}`)
  }
}
if (exportedHeaders.size !== headers.length) throw new Error("Unexpected exported security headers")
if (header("X-Frame-Options") !== "DENY" || !header("Content-Security-Policy")?.includes("frame-ancestors 'none'")) {
  throw new Error("The deployment does not prevent framing")
}

console.log("Verified hosted CSP hashes, Vercel and static headers, anti-framing, and offline checksum")
