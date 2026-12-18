// Read-only compatibility with Redacted's published REDACTED-backup-v1 envelope.
// https://github.com/hopeugetherpes/redacted/blob/main/web/crypto.mjs
import sodium from "libsodium-wrappers-sumo"

const MAX_BACKUP_BYTES = 350_000
const MAX_PLAINTEXT_BYTES = 250_000
const MAX_CIPHERTEXT_BYTES = MAX_PLAINTEXT_BYTES + 16
const MAX_CIPHERTEXT_CHARS = Math.ceil(MAX_CIPHERTEXT_BYTES * 4 / 3)
const FORMAT = "REDACTED-backup-v1"

function invalid(): never {
  throw new Error("INVALID_FILE_FORMAT")
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid()
  return value as Record<string, unknown>
}

function decode(value: unknown, length?: number): Uint8Array {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+(?![\s\S])/.test(value)) invalid()
  const variant = sodium.base64_variants.URLSAFE_NO_PADDING
  let bytes: Uint8Array
  try {
    bytes = sodium.from_base64(value, variant)
  } catch {
    return invalid()
  }
  if ((length !== undefined && bytes.length !== length) || sodium.to_base64(bytes, variant) !== value) invalid()
  return bytes
}

// The dispatch in crypto.ts reserves Enclave's current and legacy binary formats.
// All other inputs must be a bounded, versioned Redacted JSON envelope or fail.
export async function decryptRedactedBackup(
  file: File,
  password: string,
  onProgress?: (progress: number) => void,
): Promise<{ blob: Blob; fileName: string }> {
  if (file.size === 0 || file.size > MAX_BACKUP_BYTES) invalid()
  await sodium.ready

  let envelope: Record<string, unknown>
  try {
    envelope = object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer())))
  } catch {
    return invalid()
  }
  if (envelope.format !== FORMAT) invalid()
  decode(envelope.id, 16)
  const record = object(envelope.record)
  if (typeof record.revision !== "number" || !Number.isSafeInteger(record.revision) || record.revision < 1 ||
      typeof record.ciphertext !== "string" || record.ciphertext.length > MAX_CIPHERTEXT_CHARS) invalid()
  const salt = decode(record.salt, 16)
  const nonce = decode(record.nonce, 24)
  const ciphertext = decode(record.ciphertext)
  if (ciphertext.length < 16 || ciphertext.length > MAX_CIPHERTEXT_BYTES) invalid()

  // Match Redacted exactly: original UTF-8 bytes (no trimming or normalization),
  // Argon2id v1.3, 3 operations, 64 MiB, 32-byte key and authenticated context.
  if (new TextEncoder().encode(password).length > 1024) throw new Error("Password is too long.")
  const passwordBytes = sodium.from_string(password)
  let key: Uint8Array | undefined
  let plaintext: Uint8Array | undefined
  try {
    key = sodium.crypto_pwhash(32, passwordBytes, salt, 3, 64 * 1024 * 1024, sodium.crypto_pwhash_ALG_ARGON2ID13)
    sodium.memzero(passwordBytes)
    const aad = sodium.from_string(`REDACTED-v1|${envelope.id}|${record.revision}|${record.salt}`)
    onProgress?.(30)
    try {
      plaintext = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, ciphertext, aad, nonce, key)
    } catch {
      throw new Error("Decryption failed. Please check your password or file integrity.")
    }
    let payload: Record<string, unknown>
    try {
      payload = object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plaintext)))
    } catch {
      return invalid()
    }
    if (payload.version !== 1 || !Array.isArray(payload.notes) || payload.notes.length < 1 || payload.notes.length > 100) invalid()

    // Old backups contain the live write capability. Validate but never export it.
    // Reconstruct an allowlisted result rather than copying the decrypted object.
    const token = decode(payload.writeToken, 32)
    sodium.memzero(token)
    const notes = payload.notes.map(value => {
      const note = object(value)
      if (typeof note.title !== "string" || note.title.length > 150 || typeof note.html !== "string") invalid()
      return { title: note.title, html: note.html }
    })
    // JSON preserves formatting and all tabs without rendering untrusted HTML.
    // A fixed .json filename and binary download MIME prevent inline execution.
    const blob = new Blob([JSON.stringify({ version: 1, notes }, null, 2)], { type: "application/octet-stream" })
    onProgress?.(100)
    return { blob, fileName: "redacted-notepad.json" }
  } finally {
    sodium.memzero(passwordBytes)
    if (key) sodium.memzero(key)
    if (plaintext) sodium.memzero(plaintext)
  }
}
