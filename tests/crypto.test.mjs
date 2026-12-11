import assert from "node:assert/strict"
import { test } from "node:test"
import * as openpgp from "openpgp"
import sodium from "libsodium-wrappers-sumo"
import { decryptFile, encryptFile, inspectPGPKey } from "../lib/crypto.ts"
import { sanitizeDownloadName, encryptedDownloadName } from "../lib/download.ts"

const PASSWORD = "Correct Horse Battery Staple! 42"

function asFile(blob, name = "payload.encrypted") {
  return new File([blob], name, { type: "application/octet-stream" })
}

test("password encryption round-trips data and sanitizes hostile metadata", async () => {
  const source = new File(
    [new TextEncoder().encode("private payload")],
    "../report\u202Efdp.exe",
    { type: "text/plain" },
  )

  const encrypted = await encryptFile(source, PASSWORD, "password")
  const decrypted = await decryptFile(asFile(encrypted), PASSWORD, "password")

  assert.equal(await decrypted.blob.text(), "private payload")
  assert.equal(decrypted.blob.type, "application/octet-stream")
  assert.equal(decrypted.fileName, "_reportfdp.exe")
})

test("password decryption rejects a wrong password and tampered ciphertext", async () => {
  const source = new File(["authenticated payload"], "payload.txt")
  const encrypted = await encryptFile(source, PASSWORD, "password")

  await assert.rejects(
    decryptFile(asFile(encrypted), "Definitely the wrong password! 7", "password"),
    /Decryption failed/,
  )

  const tampered = new Uint8Array(await encrypted.arrayBuffer())
  tampered[tampered.length - 1] ^= 1
  await assert.rejects(decryptFile(asFile(new Blob([tampered])), PASSWORD, "password"))
})

test("PGP encryption round-trips data and exposes a verifiable fingerprint", async () => {
  const passphrase = "PGP test passphrase"
  const { privateKey, publicKey } = await openpgp.generateKey({
    type: "curve25519",
    userIDs: [{ name: "Enclave test", email: "test@example.invalid" }],
    passphrase,
  })
  const info = await inspectPGPKey(publicKey, "public")
  assert.match(info.fingerprint, /^(?:[0-9A-F]{4} )+[0-9A-F]{4}$/)

  const source = new File(["PGP payload"], "pgp.txt", { type: "text/plain" })
  const encrypted = await encryptFile(source, publicKey, "pgp")
  const decrypted = await decryptFile(asFile(encrypted), privateKey, "pgp", undefined, passphrase)

  assert.equal(await decrypted.blob.text(), "PGP payload")
  assert.equal(decrypted.fileName, "pgp.txt")
  assert.equal(decrypted.blob.type, "application/octet-stream")
})

test("download names remove path separators, controls, bidi overrides, and reserved names", () => {
  assert.equal(sanitizeDownloadName("../../secret\\name\u202Etxt.exe"), "_.._secret_nametxt.exe")
  assert.equal(sanitizeDownloadName("CON.txt"), "_CON.txt")
  assert.equal(sanitizeDownloadName("\u0000\u202E"), "download")
  assert.ok(new TextEncoder().encode(sanitizeDownloadName("😀".repeat(200))).length <= 240)
})

test("opaque ciphertext names are default; revealing the original name is opt-in", () => {
  const name = encryptedDownloadName("medical-report.pdf", "age.age")
  assert.match(name, /^enclave-[0-9a-f]{32}\.age\.age$/)
  assert.notEqual(name, encryptedDownloadName("medical-report.pdf", "age.age"))
  assert.equal(encryptedDownloadName("medical-report.pdf", "encrypted", true), "medical-report.pdf.encrypted")
})

test("legacy unauthenticated metadata cannot select the download filename", async () => {
  await sodium.ready
  const salt = sodium.randombytes_buf(16)
  const key = sodium.crypto_pwhash(32, PASSWORD, salt, sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
    sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE, sodium.crypto_pwhash_ALG_ARGON2ID13)
  const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(key)
  const payload = new TextEncoder().encode("legacy data")
  const ciphertext = sodium.crypto_secretstream_xchacha20poly1305_push(state, payload, null,
    sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL)
  sodium.memzero(key)
  for (const name of ["report.txt", "report.txt.exe"]) {
    const metadata = new TextEncoder().encode(JSON.stringify({ name, type: "text/plain", size: payload.length }))
    const length = new Uint8Array(4)
    new DataView(length.buffer).setUint32(0, metadata.length, true)
    const result = await decryptFile(new File([length, metadata, salt, header, ciphertext], "legacy.encrypted"), PASSWORD, "password")
    assert.equal(await result.blob.text(), "legacy data")
    assert.equal(result.fileName, "decrypted-legacy-file")
    assert.equal(result.filenameTrust, "legacy")
  }
})

test("current password format rejects truncation, appended bytes and excessive KDF cost", async () => {
  const plain = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "multi.bin")
  const encrypted = await encryptFile(plain, PASSWORD, "password")
  const bytes = new Uint8Array(await encrypted.arrayBuffer())
  assert.equal((await decryptFile(asFile(encrypted), PASSWORD, "password")).blob.size, plain.size)
  await assert.rejects(decryptFile(asFile(bytes.slice(0, -1)), PASSWORD, "password"))
  await assert.rejects(decryptFile(asFile(new Blob([bytes, new Uint8Array(1)])), PASSWORD, "password"))
  const hostile = bytes.slice()
  new DataView(hostile.buffer).setUint32(13, 0xffffffff, true)
  await assert.rejects(decryptFile(asFile(hostile), PASSWORD, "password"), /INVALID_FILE_FORMAT/)
})

test("metadata outside the supported bounds cannot be encrypted into an unreadable file", async () => {
  await assert.rejects(encryptFile(new File(["x"], "n".repeat(1025)), PASSWORD, "password"), /metadata/)
})
