// Android-only adapter. No file or path access is exposed to the web edition.
export type AndroidSaveBridge = {
  getPlatform(): string
  nativePromise(plugin: string, method: string, options: object): Promise<unknown>
}

const CHUNK = 256 * 1024

export async function saveAndroidBlob(bridge: AndroidSaveBridge, blob: Blob, name: string): Promise<boolean> {
  if (bridge.getPlatform() !== 'android') throw new Error('Android file picker is unavailable')
  const invoke = (method: string, options: object) => bridge.nativePromise('EnclaveFiles', method, options)
  const started = await invoke('begin', { name, size: String(blob.size) }) as { cancelled?: boolean; id?: string }
  if (started.cancelled) return false
  const id = started.id
  if (!id) throw new Error('Android did not open an output file')
  try {
    for (let offset = 0; offset < blob.size; offset += CHUNK) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + CHUNK).arrayBuffer())
      try {
        let binary = ''
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
        await invoke('write', { id, data: btoa(binary) })
      } finally { bytes.fill(0) }
    }
    await invoke('finish', { id })
    return true
  } catch {
    try { await invoke('abort', { id }) } catch { /* Android will close on destruction. */ }
    throw new Error('Could not save the file. Check the destination for an incomplete copy.')
  }
}
