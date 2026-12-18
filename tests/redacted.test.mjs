import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import sodium from "libsodium-wrappers-sumo"
import { decryptFile } from "../lib/crypto.ts"

const PASSWORD = "Épreuve e\u0301 — Test only! 42"
const NOTES = [
  { title: "Café ☕", html: "<p>First <strong>note</strong></p>" },
  { title: "Second", html: "<p>Second note &amp; emoji 🔒</p>" },
]
const fixture = name => readFile(new URL(`./fixtures/redacted/${name}`, import.meta.url), "utf8")
const file = (text, name = "not-a-redacted-extension.bin") => new File([text], name)
const unpack = text => JSON.parse(text)

test("Redacted actual current and legacy exports recover all notes, not identifiers or write capabilities", async () => {
  for (const name of ["current.encrypted", "legacy.redacted"]) {
    const source = await fixture(name)
    // Format is content-based, not filename-based; handle ordinary JSON whitespace.
    const result = await decryptFile(file(" \n" + source), PASSWORD, "password")
    assert.equal(result.fileName, "redacted-notepad.json")
    assert.equal(result.blob.type, "application/octet-stream")
    assert.deepEqual(JSON.parse(await result.blob.text()), { version: 1, notes: NOTES })
  }
})

test("Redacted rejects wrong passwords, normalization changes, and tampering in every authenticated field", async () => {
  const source = await fixture("current.encrypted")
  for (const password of ["Wrong password", PASSWORD.normalize("NFC")]) {
    assert.notEqual(password, PASSWORD)
    await assert.rejects(decryptFile(file(source), password, "password"), /Decryption failed/)
  }
  await sodium.ready
  const variant = sodium.base64_variants.URLSAFE_NO_PADDING
  const flip = value => {
    const bytes = sodium.from_base64(value, variant)
    bytes[0] ^= 1
    return sodium.to_base64(bytes, variant)
  }
  for (const property of ["id", "salt", "nonce", "ciphertext", "revision"]) {
    const changed = unpack(source)
    if (property === "id") changed.id = flip(changed.id)
    else if (property === "revision") changed.record.revision += 1
    else changed.record[property] = flip(changed.record[property])
    await assert.rejects(decryptFile(file(JSON.stringify(changed)), PASSWORD, "password"), /Decryption failed/)
  }
})

test("Redacted rejects malformed, wrong-version and oversized envelopes before key derivation", async () => {
  const source = await fixture("current.encrypted")
  const bad = [
    "{", "not a backup", JSON.stringify({ ...unpack(source), format: "REDACTED-backup-v2" }),
    " ".repeat(350001),
  ]
  for (const [field, value] of [["salt", "AA"], ["nonce", "AA"], ["revision", 0], ["revision", 1.5], ["ciphertext", "AA"], ["ciphertext", "A".repeat(333356)], ["ciphertext", unpack(source).record.ciphertext + "="]]) {
    const changed = unpack(source)
    changed.record[field] = value
    bad.push(JSON.stringify(changed))
  }
  for (const input of bad) await assert.rejects(decryptFile(file(input), PASSWORD, "password"), /INVALID_FILE_FORMAT/)
})

test("Redacted authenticated HTML remains inert JSON; unknown payload fields are stripped", async () => {
  await sodium.ready
  const variant = sodium.base64_variants.URLSAFE_NO_PADDING
  const encode = bytes => sodium.to_base64(bytes, variant)
  const salt = sodium.randombytes_buf(16), id = encode(sodium.randombytes_buf(16))
  const nonce = sodium.randombytes_buf(24), saltText = encode(salt)
  const key = sodium.crypto_pwhash(32, PASSWORD, salt, 3, 64 * 1024 * 1024, sodium.crypto_pwhash_ALG_ARGON2ID13)
  const note = { title: "Test", html: "<script>alert(1)</script><img src=x onerror=alert(1)>", secret: "discard" }
  const encrypted = payload => JSON.stringify({
    format: "REDACTED-backup-v1", id, record: {
      salt: saltText, nonce: encode(nonce), revision: 1,
      ciphertext: encode(sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        JSON.stringify(payload), `REDACTED-v1|${id}|1|${saltText}`, null, nonce, key)),
    },
  })
  const writeToken = encode(sodium.randombytes_buf(32))
  // Use one nonce per encryption in this test, including negative test cases.
  try {
    const valid = encrypted({ version: 1, writeToken, notes: [note], identifier: id })
    const result = await decryptFile(file(valid), PASSWORD, "password")
    const json = await result.blob.text()
    assert.deepEqual(JSON.parse(json), { version: 1, notes: [{ title: note.title, html: note.html }] })
    assert.ok(!json.includes(writeToken))
    assert.ok(!json.includes(id))
    for (const invalid of [{ version: 2, writeToken, notes: [note] }, { version: 1, writeToken, notes: [] }, { version: 1, writeToken, notes: [{ title: 3, html: "x" }] }]) {
      nonce.set(sodium.randombytes_buf(24))
      await assert.rejects(decryptFile(file(encrypted(invalid)), PASSWORD, "password"), /INVALID_FILE_FORMAT/)
    }
  } finally { sodium.memzero(key) }
})
