"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { generateAgeKeyPair, MAX_AGE_KEY_LENGTH } from "@/lib/age"
import { downloadBlob } from "@/lib/download"

export function AgeKeyInput({ value, onChange, disabled, kind }: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  kind: "public" | "private"
}) {
  const [generating, setGenerating] = useState(false)
  const [generatedIdentity, setGeneratedIdentity] = useState("")
  const [generatedRecipient, setGeneratedRecipient] = useState("")
  const [saving, setSaving] = useState(false)
  const [downloadStarted, setDownloadStarted] = useState(false)
  const [error, setError] = useState("")

  async function generate() {
    setGenerating(true)
    setError("")
    onChange("")
    try {
      const pair = await generateAgeKeyPair()
      onChange("")
      setGeneratedIdentity(pair.identity)
      setGeneratedRecipient(pair.recipient)
      setDownloadStarted(false)
    } catch {
      setError("Key generation failed. Please try a supported browser.")
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">
        {kind === "public" ? "Post-quantum age public key" : "Post-quantum age private key"}
        <Textarea
          value={value}
          onChange={event => onChange(event.target.value)}
          disabled={disabled || generating || !!generatedIdentity}
          maxLength={MAX_AGE_KEY_LENGTH}
          placeholder={kind === "public" ? "age1pq1…" : "AGE-SECRET-KEY-PQ-1…"}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          className="mt-2 font-mono break-all"
        />
      </label>
      <label className="block text-sm">
        Or import a text key file
        <input type="file" className="block max-w-full mt-1 text-sm" disabled={disabled || generating || !!generatedIdentity}
          onChange={async event => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (!file) return
            setError("")
            if (file.size > MAX_AGE_KEY_LENGTH) { setError("Key file is too large."); return }
            try { onChange(await file.text()) } catch { setError("Could not read the key file.") }
          }} />
      </label>
      {kind === "public" && (
        <Button type="button" variant="outline" onClick={generate} disabled={disabled || generating || !!generatedIdentity}>
          {generating ? "Generating…" : "Generate hybrid key pair"}
        </Button>
      )}
      {generatedIdentity && (
        <div className="space-y-2 border rounded-lg p-3">
          <p className="text-sm font-semibold">Save your private key before encrypting.</p>
          <p className="text-xs text-muted-foreground">The private key file is unencrypted. Store it securely. Enclave cannot recover it for you.</p>
          <Button type="button" variant="outline" disabled={disabled || saving} onClick={async () => {
            setSaving(true)
            setError("")
            try { if (await downloadBlob(new Blob([generatedIdentity + "\n"], { type: "text/plain" }), "age-private-key.txt")) setDownloadStarted(true) }
            catch { setError("Could not save the private key.") }
            finally { setSaving(false) }
          }}>{saving ? "Saving…" : "Download private key"}</Button>
          <Button type="button" disabled={disabled || saving || !downloadStarted} onClick={() => {
            onChange(generatedRecipient)
            setGeneratedIdentity("")
            setGeneratedRecipient("")
            setDownloadStarted(false)
          }}>I saved the private key — use this public key</Button>
          <Button type="button" variant="ghost" disabled={disabled || saving} onClick={() => {
            setGeneratedIdentity("")
            setGeneratedRecipient("")
            setDownloadStarted(false)
          }}>Discard generated key pair</Button>
        </div>
      )}
      {kind === "public" && <p className="text-xs text-muted-foreground">Uses ML-KEM-768 + X25519. The downloaded file is standard binary .age; its filename is not encrypted. See '{<a href="https://github.com/hopeugetherpes/enclave/tree/main/upstream" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Age</a>}' for post-quantum encryption.</p>}
      {kind === "private" && <p className="text-xs text-muted-foreground">Use a native hybrid private key. The output is released only after the encrypted stream is authenticated. Uses ML-KEM-768 + X25519. The encrypted file is standard binary .age; its filename is not encrypted. See '{<a href="https://github.com/hopeugetherpes/enclave/tree/main/upstream" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Age</a>}' for post-quantum encryption.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
