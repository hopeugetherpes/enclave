import assert from "node:assert/strict"
import { test } from "node:test"
import { readFile } from "node:fs/promises"
import { generateAgeKeyPair, encryptAgeFile, decryptAgeFile } from "../lib/age.ts"
import { encryptFile, decryptFile } from "../lib/crypto.ts"

const fixture = name => readFile(new URL("fixtures/age/" + name, import.meta.url))
const asAgeFile = blob => new File([blob], "payload.bin.age")

test("native age v1.4.0 CLI fixture decrypts with a commented identity file", async () => {
  const identity = await fixture("identity.txt")
  const encrypted = await fixture("fixture.age")
  const result = await decryptAgeFile(asAgeFile(encrypted), identity.toString())
  assert.deepEqual(Buffer.from(await result.blob.arrayBuffer()), await fixture("plaintext.txt"))
  assert.equal(result.fileName, "payload.bin")
})

test("hybrid key generation, empty, single and multi-chunk round trips", async () => {
  const { identity, recipient } = await generateAgeKeyPair()
  assert.match(identity, /^AGE-SECRET-KEY-PQ-1/)
  assert.match(recipient, /^age1pq1/)
  for (const size of [0, 1, 65536, 65537, 196609]) {
    const input = new Uint8Array(size).map((_, i) => i % 251)
    const ciphertext = await encryptFile(new File([input], "payload.bin"), recipient, "age")
    const result = await decryptFile(asAgeFile(ciphertext), identity, "age")
    assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()), input)
    assert.equal(result.blob.type, "application/octet-stream")
  }
})

test("wrong key, altered header, altered payload and truncated data are rejected", async () => {
  const { identity, recipient } = await generateAgeKeyPair()
  const wrong = await generateAgeKeyPair()
  const encrypted = await encryptAgeFile(new File([new Uint8Array(150000)], "payload.bin"), recipient)
  await assert.rejects(decryptAgeFile(asAgeFile(encrypted), wrong.identity))
  const bytes = new Uint8Array(await encrypted.arrayBuffer())
  const header = bytes.slice()
  header[35] = header[35] === 65 ? 66 : 65
  await assert.rejects(decryptAgeFile(asAgeFile(header), identity))
  const payload = bytes.slice()
  payload[payload.length - 1] ^= 1
  await assert.rejects(decryptAgeFile(asAgeFile(payload), identity))
  await assert.rejects(decryptAgeFile(asAgeFile(bytes.slice(0, -1)), identity))
  await assert.rejects(decryptAgeFile(asAgeFile(bytes.slice(0, -65552)), identity))
})

test("only native hybrid keys and bounded binary headers are accepted", async () => {
  const { identity, recipient } = await generateAgeKeyPair()
  const file = new File(["hello"], "file.txt")
  for (const invalid of ["age1legacy", "bad", recipient + "\n" + recipient, "x".repeat(8193)]) {
    await assert.rejects(encryptAgeFile(file, invalid))
  }
  await assert.rejects(decryptAgeFile(asAgeFile("age-encryption.org/v1\n-> X25519 x\nabc\n--- abc\n"), identity))
  await assert.rejects(decryptAgeFile(asAgeFile("age-encryption.org/v1\n" + "A".repeat(100000)), identity))
  const ciphertext = await encryptAgeFile(file, recipient)
  await assert.rejects(decryptAgeFile(asAgeFile(ciphertext), "AGE-SECRET-KEY-1LEGACY"))
})

test("native age password encrypts the file itself, rejects a wrong password and tampering", async () => {
  const { encryptAgePasswordFile, decryptAgePasswordFile } = await import("../lib/age.ts")
  const password = "test-only long synthetic password #1"
  const input = new Uint8Array(65537).map((_, i) => i % 251)
  const encrypted = await encryptAgePasswordFile(new File([input], "payload.bin"), password)
  assert.match(await encrypted.slice(0, 100).text(), /^age-encryption\.org\/v1\n-> scrypt \S+ 18\n/)
  const result = await decryptAgePasswordFile(asAgeFile(encrypted), password)
  assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()), input)
  assert.equal(result.fileName, "payload.bin")
  await assert.rejects(decryptAgePasswordFile(asAgeFile(encrypted), "wrong password"))
  const bytes = new Uint8Array(await encrypted.arrayBuffer())
  bytes[bytes.length - 1] ^= 1
  await assert.rejects(decryptAgePasswordFile(asAgeFile(bytes), password))
  const fake = "age-encryption.org/v1\n-> scrypt " + "A".repeat(22) + " 30\n" + "A".repeat(43) + "\n--- " + "A".repeat(43) + "\n"
  await assert.rejects(decryptAgePasswordFile(asAgeFile(fake), password), /memory limit/)
  await assert.rejects(encryptAgePasswordFile(new File([], "empty"), ""))
})

test("nested native age requires BOTH file password and hybrid private key", async () => {
  const { encryptAgeDualFile, decryptAgeDualFile, decryptAgePasswordFile } = await import("../lib/age.ts")
  const { recipient, identity } = await generateAgeKeyPair()
  const wrong = await generateAgeKeyPair()
  const password = "test-only long synthetic password #2"
  const input = new File(["two independent layers"], "payload.txt")
  const encrypted = new File([await encryptAgeDualFile(input, recipient, password)], "payload.txt.age.age")
  await assert.rejects(decryptAgePasswordFile(encrypted, password))
  await assert.rejects(decryptAgeDualFile(encrypted, wrong.identity, password))
  const outer = await decryptAgeFile(encrypted, identity)
  assert.match(await outer.blob.slice(0, 100).text(), /^age-encryption\.org\/v1\n-> scrypt /)
  assert.equal(outer.fileName, "payload.txt.age")
  await assert.rejects(decryptAgeDualFile(encrypted, identity, "wrong password"))
  const result = await decryptAgeDualFile(encrypted, identity, password)
  assert.equal(await result.blob.text(), await input.text())
  assert.equal(result.fileName, input.name)
})

test("Enclave v3.3.1 files remain decryptable after the Typage upgrade", async () => {
  const { decryptAgePasswordFile, decryptAgeDualFile } = await import("../lib/age.ts")
  const identity = (await fixture("v3.3.1-identity.txt")).toString()
  const password = "synthetic regression password, not a real secret"
  const expected = await fixture("v3.3.1-plaintext.txt")
  const results = [
    await decryptAgeFile(asAgeFile(await fixture("v3.3.1-hybrid.age")), identity),
    await decryptAgePasswordFile(asAgeFile(await fixture("v3.3.1-password.age")), password),
    await decryptAgeDualFile(new File([await fixture("v3.3.1-dual.age")], "payload.bin.age.age"), identity, password),
  ]
  for (const result of results) assert.deepEqual(Buffer.from(await result.blob.arrayBuffer()), expected)
})
