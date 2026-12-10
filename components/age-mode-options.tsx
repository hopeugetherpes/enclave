"use client"

import { useId } from "react"
import { ageLicenseNotices } from "@/upstream/browser-age/notices.mjs"
import type { AgeMode } from "@/lib/age"

const options: { value: AgeMode; title: string; description: string }[] = [
  { value: "key", title: "Post-Quantum Key", description: "Hybrid ML-KEM-768 + X25519. Private key required." },
  { value: "password", title: "Post-Quantum Password (symmetric)", description: "Native age password encryption (scrypt + ChaCha20-Poly1305). No key pair needed." },
  { value: "both", title: "Post-Quantum Key + Password", description: "Two nested age layers. Both the private key and file password are required." },
]

export function AgeModeOptions({ value, onChange, disabled }: { value: AgeMode; onChange: (mode: AgeMode) => void; disabled: boolean }) {
  const groupName = useId()
  return (
    <fieldset className="space-y-2 mt-4" disabled={disabled}>
      <legend className="font-medium text-sm mb-2">Age encryption options</legend>
      {options.map(option => (
        <label key={option.value} className="flex items-start gap-3 border rounded-md p-3 cursor-pointer">
          <input type="radio" name={groupName} value={option.value} checked={value === option.value}
            onChange={() => onChange(option.value)} className="mt-1 accent-primary" />
          <span>
            <span className="flex flex-wrap items-center gap-2 font-medium text-sm">
              {option.title}
              <span className="rounded-full border px-2 py-0.5 text-xs font-normal text-muted-foreground">Experimental</span>
            </span>
            <span className="block text-xs text-muted-foreground">{option.description}</span>
          </span>
        </label>
      ))}
      {value !== "key" && <p className="text-xs text-muted-foreground">Age password derivation uses about 256 MiB of memory. A strong, unique password is essential.</p>}
      <details className="text-xs text-muted-foreground">
        <summary>Third-party licenses (age / Typage / noble / scure)</summary>
        <pre className="mt-2 whitespace-pre-wrap max-h-60 overflow-y-auto">{ageLicenseNotices}</pre>
      </details>
    </fieldset>
  )
}
