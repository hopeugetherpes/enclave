// Password bytes were historically used exactly as entered. This recovery
// option is explicit and decryption-only: never change ciphertext generation.
export type PasswordNormalization = "exact" | "NFC" | "NFD"

export function normalizeDecryptionPassword(password: string, normalization: PasswordNormalization): string {
  return normalization === "exact" ? password : password.normalize(normalization)
}
