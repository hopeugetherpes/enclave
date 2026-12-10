// Narrow declaration for the four unmodified Typage exports included in the bundle.
export function generateHybridIdentity(): Promise<string>
export function identityToRecipient(identity: string): Promise<string>
export class Encrypter {
  addRecipient(recipient: string): void
  setPassphrase(passphrase: string): void
  setScryptWorkFactor(logN: number): void
  encrypt(file: ReadableStream<Uint8Array>): Promise<ReadableStream<Uint8Array>>
}
export class Decrypter {
  addIdentity(identity: string): void
  addPassphrase(passphrase: string): void
  decrypt(file: ReadableStream<Uint8Array>): Promise<ReadableStream<Uint8Array>>
}
