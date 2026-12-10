// Maintenance-only smoke test. Use an existing Playwright installation, not an
// application dependency. Example: PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-age-browser.mjs
import assert from "node:assert/strict"
import { readFile, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const modulePath = process.env.PLAYWRIGHT_MODULE
if (!modulePath) throw new Error("Set PLAYWRIGHT_MODULE to an existing Playwright index.mjs")
const { chromium } = await import(pathToFileURL(modulePath).href)
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
})
const temp = await mkdtemp(join(tmpdir(), "enclave-age-smoke-"))
try {
  const context = await browser.newContext({ acceptDownloads: true, offline: true })
  const page = await context.newPage()
  page.setDefaultTimeout(90000)
  const network = []
  page.on("request", r => { if (/^https?:/i.test(r.url())) network.push(r.url()) })
  page.on("dialog", async d => { console.error(d.message()); await d.dismiss() })
  const offline = pathToFileURL(resolve("out/enclave.html")).href
  await page.goto(offline)
  const data = Buffer.from("Offline post-quantum smoke test\n")
  await page.getByLabel("Choose a file", { exact: true }).setInputFiles({ name: "test.txt", mimeType: "text/plain", buffer: data })
  await page.getByRole("button", { name: "Age / Post-Quantum", exact: true }).click()
  await page.getByRole("button", { name: "Generate hybrid key pair", exact: true }).click()
  const keyDownload = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download private key", exact: true }).click()
  const identityPath = join(temp, "identity.txt")
  await (await keyDownload).saveAs(identityPath)
  assert.match(await readFile(identityPath, "utf8"), /^AGE-SECRET-KEY-PQ-1/)
  await page.getByRole("button", { name: "I saved the private key — use this public key", exact: true }).click()
  await page.getByRole("button", { name: "Encrypt File", exact: true }).click()
  const encryptedDownload = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download Encrypted File", exact: true }).click()
  const encrypted = await encryptedDownload
  assert.equal(encrypted.suggestedFilename(), "test.txt.age")
  const cipherPath = join(temp, "test.txt.age")
  await encrypted.saveAs(cipherPath)
  await page.getByRole("button", { name: "Decryption", exact: true }).click()
  await page.getByLabel("Choose a file", { exact: true }).setInputFiles(cipherPath)
  await page.getByRole("button", { name: "Age / Post-Quantum", exact: true }).click()
  await page.getByPlaceholder("AGE-SECRET-KEY-PQ-1…").fill(await readFile(identityPath, "utf8"))
  await page.getByRole("button", { name: "Decrypt File", exact: true }).click()
  const decryptedDownload = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download Decrypted File", exact: true }).click()
  const decrypted = await decryptedDownload
  assert.equal(decrypted.suggestedFilename(), "test.txt")
  const plainPath = join(temp, "test.txt")
  await decrypted.saveAs(plainPath)
  assert.deepEqual(await readFile(plainPath), data)
  const password = "Synthetic browser test #2026 password"
  const publicKey = (await import("../upstream/browser-age/age-engine.mjs")).identityToRecipient
  const recipient = await publicKey((await readFile(identityPath, "utf8")).trim())
  for (const mode of ["password", "both"]) {
    const option = mode === "password" ? /^Post-Quantum Password/ : /^Post-Quantum Key \+ Password/
    await page.goto(offline)
    await page.getByLabel("Choose a file", { exact: true }).setInputFiles({ name: "test.txt", mimeType: "text/plain", buffer: data })
    await page.getByRole("button", { name: "Age / Post-Quantum", exact: true }).click()
    await page.getByRole("radio", { name: option }).check()
    if (mode === "both") await page.getByPlaceholder("age1pq1…").fill(recipient)
    await page.getByPlaceholder("Enter age file password").fill(password)
    await page.getByRole("button", { name: "Encrypt File", exact: true }).click()
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download Encrypted File", exact: true }).click()
    const artifact = await download
    const name = mode === "both" ? "test.txt.age.age" : "test.txt.age"
    assert.equal(artifact.suggestedFilename(), name)
    const path = join(temp, name)
    await artifact.saveAs(path)
    await page.getByRole("button", { name: "Decryption", exact: true }).click()
    await page.getByLabel("Choose a file", { exact: true }).setInputFiles(path)
    await page.getByRole("button", { name: "Age / Post-Quantum", exact: true }).click()
    await page.getByRole("radio", { name: option }).check()
    if (mode === "both") await page.getByPlaceholder("AGE-SECRET-KEY-PQ-1…").fill(await readFile(identityPath, "utf8"))
    await page.getByPlaceholder("Enter age file password").fill(password)
    await page.getByRole("button", { name: "Decrypt File", exact: true }).click()
    const resultDownload = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download Decrypted File", exact: true }).click()
    const result = await resultDownload
    assert.equal(result.suggestedFilename(), "test.txt")
    await result.saveAs(plainPath)
    assert.deepEqual(await readFile(plainPath), data)
    console.log("Offline browser: " + mode + " round trip")
  }
  assert.deepEqual(network, [])
  console.log("Offline browser: hybrid generation, key download, encryption, decryption, no HTTP(S) requests")
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}
