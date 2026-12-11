// The checked-in age runtime is invisible to pnpm audit. Query its exact
// published versions, not the latest versions, without installing anything.
import { readFile } from "node:fs/promises"

const manifest = JSON.parse(await readFile(new URL("../upstream/browser-age/source/manifest.json", import.meta.url), "utf8"))
const pkg = JSON.parse(await readFile(new URL("../upstream/browser-age/source/typage/package.json", import.meta.url), "utf8"))
if (pkg.name !== "age-encryption" || pkg.version !== manifest.typage.version ||
    Object.keys(pkg.dependencies).sort().join() !== Object.keys(manifest.packages).sort().join()) {
  throw new Error("Upstream manifest does not describe the checked-in Typage dependencies")
}
const versions = { [pkg.name]: [pkg.version] }
for (const [name, { version }] of Object.entries(manifest.packages)) {
  const local = JSON.parse(await readFile(new URL("../upstream/browser-age/source/packages/" + name + "/package.json", import.meta.url), "utf8"))
  if (local.name !== name || local.version !== version) throw new Error("Upstream version mismatch: " + name)
  versions[name] = [version]
}
const response = await fetch("https://registry.npmjs.org/-/npm/v1/security/advisories/bulk", {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify(versions),
  signal: AbortSignal.timeout(30000),
})
if (!response.ok) throw new Error("Upstream advisory query failed: HTTP " + response.status)
const advisories = await response.json()
if (!advisories || typeof advisories !== "object" || Array.isArray(advisories) ||
    Object.values(advisories).some(list => !Array.isArray(list))) throw new Error("Malformed advisory response")
console.log("Queried exact checked-in age runtime versions:", JSON.stringify(versions))
console.log("Registry advisory response:", JSON.stringify(advisories))
if (Object.values(advisories).flat().length) {
  // The endpoint may return advisories covering a range of versions. Review
  // any returned advisory rather than silently treating it as inapplicable.
  throw new Error("Upstream advisory returned; review its affected version range")
}
