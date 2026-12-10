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
