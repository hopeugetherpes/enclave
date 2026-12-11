// Browser adapter for the native age hybrid format. No custom cryptography.
import { Decrypter, Encrypter, generateHybridIdentity, identityToRecipient } from "../upstream/browser-age/age-engine.mjs"
import { sanitizeDownloadName } from "./download.ts"

export const MAX_AGE_KEY_LENGTH = 8192
const MAX_HEADER_BYTES = 64 * 1024
const MAX_RECIPIENTS = 32
const HYBRID_STANZA = /^-> mlkem768x25519 [A-Za-z0-9+/]{1494}$/
const STANZA_BODY = /^[A-Za-z0-9+/]{43}$/
const HEADER_MAC = /^--- [A-Za-z0-9+/]{43}$/

function parseKey(input: string, type: "public" | "private"): string {
  if (input.length > MAX_AGE_KEY_LENGTH) throw new Error("Age key is too large.")
  const lines = input.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("#"))
  const pattern = type === "public" ? /^age1pq1[a-z0-9]+$/ : /^AGE-SECRET-KEY-PQ-1[A-Z0-9]+$/
  if (lines.length !== 1 || !pattern.test(lines[0])) {
    throw new Error("A single native post-quantum age key is required.")
  }
  return lines[0]
}

export async function generateAgeKeyPair() {
  const identity = await generateHybridIdentity()
  const recipient = await identityToRecipient(identity)
  return { identity, recipient }
}

// Restrict the experimental mode to native hybrid recipient stanzas. In particular,
// don't accept legacy, passphrase or mixed recipient headers; bound parsing work
// before invoking the upstream parser. The upstream AEAD/MAC performs authentication.
async function assertHybridHeader(file: Blob) {
  const text = await file.slice(0, MAX_HEADER_BYTES).text()
  const lines = text.split("\n")
  if (lines[0] !== "age-encryption.org/v1") throw new Error("Not a binary age file.")
  let count = 0
  for (let i = 1; i < lines.length; i += 2) {
    if (HEADER_MAC.test(lines[i]) && i < lines.length - 1 && count > 0) return
    if (!HYBRID_STANZA.test(lines[i]) || !STANZA_BODY.test(lines[i + 1] ?? "") || ++count > MAX_RECIPIENTS) break
  }
  throw new Error("Only native hybrid age files with at most 32 recipients are supported.")
}

function progressStream(file: Blob, onProgress?: (p: number) => void) {
  let read = 0
  return file.stream().pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      read += chunk.length
      onProgress?.(Math.min(95, Math.floor(95 * read / Math.max(1, file.size))))
      controller.enqueue(chunk)
    },
  }))
}

export async function encryptAgeFile(file: File, publicKey: string, onProgress?: (p: number) => void): Promise<Blob> {
  const key = parseKey(publicKey, "public")
  try {
    const encrypter = new Encrypter()
    encrypter.addRecipient(key)
    const stream = await encrypter.encrypt(progressStream(file, onProgress))
    const result = await new Response(stream).blob()
    onProgress?.(100)
    return new Blob([result], { type: "application/octet-stream" })
  } catch {
    throw new Error("Age encryption failed. Check the recipient key and available memory.")
  }
}

export async function decryptAgeFile(file: File, privateKey: string, onProgress?: (p: number) => void) {
  const key = parseKey(privateKey, "private")
  await assertHybridHeader(file)
  try {
    const decrypter = new Decrypter()
    decrypter.addIdentity(key)
    const stream = await decrypter.decrypt(progressStream(file, onProgress))
    // Do not release any plaintext until the entire authenticated stream succeeds.
    const result = await new Response(stream).blob()
    onProgress?.(100)
    return {
      blob: new Blob([result], { type: "application/octet-stream" }),
      fileName: sanitizeDownloadName(file.name.replace(/\.age$/i, ""), "decrypted-file"),
      filenameTrust: "external" as const,
    }
  } catch {
    throw new Error("Age decryption failed. Check the private key and file integrity.")
  }
}

export type AgeMode = "key" | "password" | "both"
export const AGE_SCRYPT_WORK_FACTOR = 18
const SCRYPT_STANZA = /^-> scrypt [A-Za-z0-9+/]{22} ([1-9][0-9]?)$/

function assertPassphrase(passphrase: string) {
  if (typeof passphrase !== "string" || passphrase.length === 0 || passphrase.length > 4096) {
    throw new Error("A non-empty passphrase of at most 4096 characters is required.")
  }
}

// Bound untrusted KDF work before passing any attacker-controlled header into Typage.
// Age's native password format has one scrypt stanza, never a mixed recipient list.
async function assertPasswordHeader(file: Blob) {
  const lines = (await file.slice(0, MAX_HEADER_BYTES).text()).split("\n")
  const match = SCRYPT_STANZA.exec(lines[1] ?? "")
  if (lines[0] !== "age-encryption.org/v1" || !match ||
      !STANZA_BODY.test(lines[2] ?? "") || !HEADER_MAC.test(lines[3] ?? "") || lines.length < 5) {
    throw new Error("Only native binary age passphrase files are supported.")
  }
  if (Number(match[1]) > AGE_SCRYPT_WORK_FACTOR) {
    throw new Error("This age file exceeds Enclave's browser scrypt memory limit (logN 18).")
  }
}

export async function encryptAgePasswordFile(file: File, passphrase: string, onProgress?: (p: number) => void): Promise<Blob> {
  assertPassphrase(passphrase)
  try {
    const encrypter = new Encrypter()
    encrypter.setPassphrase(passphrase)
    encrypter.setScryptWorkFactor(AGE_SCRYPT_WORK_FACTOR)
    const stream = await encrypter.encrypt(progressStream(file, onProgress))
    const result = await new Response(stream).blob()
    onProgress?.(100)
    return new Blob([result], { type: "application/octet-stream" })
  } catch {
    throw new Error("Age password encryption failed. Check available memory.")
  }
}

export async function decryptAgePasswordFile(file: File, passphrase: string, onProgress?: (p: number) => void) {
  assertPassphrase(passphrase)
  await assertPasswordHeader(file)
  try {
    const decrypter = new Decrypter()
    decrypter.addPassphrase(passphrase)
    const stream = await decrypter.decrypt(progressStream(file, onProgress))
    const result = await new Response(stream).blob()
    onProgress?.(100)
    return {
      blob: new Blob([result], { type: "application/octet-stream" }),
      fileName: sanitizeDownloadName(file.name.replace(/\.age$/i, ""), "decrypted-file"),
      filenameTrust: "external" as const,
    }
  } catch {
    throw new Error("Age password decryption failed. Check the passphrase and file integrity.")
  }
}

// Two independent native age envelopes: password-encrypted inside, hybrid outside.
// No OR-recipient list, custom KEM or change to the age wire format.
export async function encryptAgeDualFile(file: File, recipient: string, passphrase: string, onProgress?: (p: number) => void): Promise<Blob> {
  parseKey(recipient, "public")
  assertPassphrase(passphrase)
  const inner = await encryptAgePasswordFile(file, passphrase, p => onProgress?.(Math.floor(p / 2)))
  return encryptAgeFile(new File([inner], "inner.age"), recipient, p => onProgress?.(50 + Math.floor(p / 2)))
}

export async function decryptAgeDualFile(file: File, identity: string, passphrase: string, onProgress?: (p: number) => void) {
  assertPassphrase(passphrase)
  const inner = await decryptAgeFile(file, identity, p => onProgress?.(Math.floor(p / 2)))
  return decryptAgePasswordFile(new File([inner.blob], inner.fileName), passphrase, p => onProgress?.(50 + Math.floor(p / 2)))
}
