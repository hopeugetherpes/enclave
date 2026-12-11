// Maintenance-only browser test; Playwright is not an application dependency.
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { readFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

if (!process.env.PLAYWRIGHT_MODULE) throw new Error("Set PLAYWRIGHT_MODULE")
const engines = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href)
const engine = process.env.BROWSER_ENGINE || "chromium"
if (!["chromium", "firefox", "webkit"].includes(engine)) throw new Error("Unsupported engine")
const browser = await engines[engine].launch({
  ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}),
  ...(engine === "chromium" ? { args: ["--no-sandbox", "--disable-dev-shm-usage"] } : {}),
})
const temp = await mkdtemp(join(tmpdir(), "enclave-offline-security-"))
try {
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: "block" })
  const unexpected = []
  await context.route(/^https?:/i, route => { unexpected.push(route.request().url()); return route.abort() })
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", e => errors.push(e.message))
  await page.addInitScript(() => {
    globalThis.enclaveCspViolations = []
    document.addEventListener("securitypolicyviolation", e => {
      globalThis.enclaveCspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI })
    })
  })
  page.on("dialog", d => d.dismiss())
  const offline = pathToFileURL(resolve("out/enclave.html")).href
  await page.goto(offline)
  const plain = Buffer.from("Unicode recovery fixture")
  const password = "Synthetic café password #42".normalize("NFC")
  await page.getByLabel("Choose a file", { exact: true }).setInputFiles({ name: "unicode.txt", mimeType: "text/plain", buffer: plain })
  await page.getByPlaceholder("Enter a strong password").fill(password)
  await page.getByRole("button", { name: "Encrypt File", exact: true }).click()
  const encryptedDownload = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download Encrypted File", exact: true }).click()
  const cipherPath = join(temp, "unicode.txt.encrypted")
  await (await encryptedDownload).saveAs(cipherPath)
  await page.getByRole("button", { name: "Decryption", exact: true }).click()
  await page.getByLabel("Choose a file", { exact: true }).setInputFiles(cipherPath)
  await page.getByPlaceholder("Enter your password", { exact: true }).fill(password.normalize("NFD"))
  await page.getByText("Unicode password recovery (optional)", { exact: true }).click()
  assert.equal(await page.getByLabel("Password encoding").inputValue(), "exact")
  await page.getByLabel("Password encoding").selectOption("NFC")
  await page.getByRole("button", { name: "Decrypt File", exact: true }).click()
  const decrypted = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download Decrypted File", exact: true }).click()
  const plainPath = join(temp, "recovered.txt")
  await (await decrypted).saveAs(plainPath)
  assert.deepEqual(await readFile(plainPath), plain)
  // No app-generated CSP violations should occur during the legitimate workflow.
  assert.deepEqual(await page.evaluate(() => globalThis.enclaveCspViolations), [])
  assert.deepEqual(errors, [])
  assert.deepEqual(unexpected, [])
  // An unrecognized script cannot execute, even when inserted into the DOM.
  const blocked = await page.evaluate(() => {
    const script = document.createElement("script")
    script.textContent = "globalThis.enclaveUnexpectedScriptRan=true"
    document.body.append(script)
    return globalThis.enclaveUnexpectedScriptRan !== true
  })
  assert.equal(blocked, true)
  await page.waitForFunction(() => globalThis.enclaveCspViolations.some(v => v.blocked === "inline"))
  console.log(`PASS ${engine} ${browser.version()}: offline password round trip, explicit Unicode recovery, no unexpected HTTP(S) or CSP violations, injected inline script blocked`)
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}
