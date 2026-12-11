"use client"

import { useState } from "react"
import { FileUpload } from "@/components/file-upload"
import { PasswordInput } from "@/components/password-input"
import { AgeModeOptions } from "@/components/age-mode-options"
import { AgeMode, decryptAgePasswordFile, decryptAgeDualFile } from "@/lib/age"
import { AgeKeyInput } from "@/components/age-key-input"
import { PGPKeyInput } from "@/components/pgp-key-input"
import { FeaturesPanel } from "@/components/features-panel"
import { Button } from "@/components/ui/button"
import { Key, Download, AlertCircle } from "lucide-react"
import { decryptFile } from "@/lib/crypto"
import { downloadBlob } from "@/lib/download"
import { normalizeDecryptionPassword, type PasswordNormalization } from "@/lib/password-normalization"

export function DecryptionTab() {
  const [file, setFile] = useState<File | null>(null)
  const [decryptionMethod, setDecryptionMethod] = useState<"password" | "pgp" | "age">("password")
  const [password, setPassword] = useState("")
  const [normalization, setNormalization] = useState<PasswordNormalization>("exact")
  const [pgpKey, setPgpKey] = useState("")
  const [ageKey, setAgeKey] = useState("")
  const [ageMode, setAgeMode] = useState<AgeMode>("key")
  const [pgpPassphrase, setPgpPassphrase] = useState("")
  const [isDecrypting, setIsDecrypting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [decryptedBlob, setDecryptedBlob] = useState<Blob | null>(null)
  const [decryptedFileName, setDecryptedFileName] = useState("")
  const [showInvalidFileError, setShowInvalidFileError] = useState(false)

  const handleDecrypt = async () => {
    if (!file || (decryptionMethod === "password" && !password) || (decryptionMethod === "pgp" && !pgpKey) || (decryptionMethod === "age" && ((ageMode !== "password" && !ageKey) || (ageMode !== "key" && !password)))) {
      return
    }

    setIsDecrypting(true)
    setProgress(0)
    setShowInvalidFileError(false)

    try {
      const filePassword = normalizeDecryptionPassword(password, normalization)
      const result = decryptionMethod === "age" && ageMode === "password"
        ? await decryptAgePasswordFile(file, filePassword, setProgress)
        : decryptionMethod === "age" && ageMode === "both"
          ? await decryptAgeDualFile(file, ageKey, filePassword, setProgress)
          : await decryptFile(
        file,
        decryptionMethod === "password" ? filePassword : decryptionMethod === "pgp" ? pgpKey : ageKey,
        decryptionMethod,
        (p) => setProgress(p),
        decryptionMethod === "pgp" ? pgpPassphrase : undefined,
      )
      setDecryptedBlob(result.blob)
      setDecryptedFileName(result.fileName)
    } catch (error) {
      console.error("[Enclave] Decryption error:", error)
      if (error instanceof Error && error.message === "INVALID_FILE_FORMAT") {
        setShowInvalidFileError(true)
      } else {
        alert("Decryption failed: " + (error instanceof Error ? error.message : "Unknown error"))
      }
    } finally {
      setPassword(""); setNormalization("exact")
      setAgeKey("")
      setPgpKey("")
      setPgpPassphrase("")
      setIsDecrypting(false)
    }
  }

  const handleDownload = () => {
    if (!decryptedBlob) return
    downloadBlob(decryptedBlob, decryptedFileName || "decrypted-file")
  }

  const handleReset = () => {
    setFile(null)
    setPassword(""); setNormalization("exact")
    setAgeKey("")
    setPgpKey("")
    setPgpPassphrase("")
    setDecryptedBlob(null)
    setDecryptedFileName("")
    setProgress(0)
    setShowInvalidFileError(false)
  }

  return (
    <div className="space-y-8">
      {/* Step 1: Choose File */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
            style={{ backgroundColor: "#36b3fd", color: "white" }}
          >
            1
          </div>
          <h3 className="font-semibold text-lg">Choose a file to decrypt</h3>
        </div>
        <FileUpload file={file} onFileSelect={setFile} disabled={isDecrypting || !!decryptedBlob} />
        {!file && (
          <div className="mt-6">
            <FeaturesPanel />
          </div>
        )}
      </div>

      {showInvalidFileError && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-500">
                This file was not encrypted using Enclave or the file may be corrupted!
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Please ensure you selected the correct file that was encrypted with Enclave.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Decryption Method */}
      {file && !decryptedBlob && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              2
            </div>
            <h3 className="font-semibold text-lg">Select decryption method</h3>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant={decryptionMethod === "password" ? "default" : "outline"}
              onClick={() => { setAgeKey(""); setPassword(""); setNormalization("exact"); setDecryptionMethod("password") }}
              className="flex-1"
              disabled={isDecrypting}
            >
              Password
            </Button>
            <Button
              variant={decryptionMethod === "pgp" ? "default" : "outline"}
              onClick={() => { setAgeKey(""); setPassword(""); setNormalization("exact"); setDecryptionMethod("pgp") }}
              className="flex-1"
              disabled={isDecrypting}
            >
              PGP Key
            </Button>
            <Button
              variant={decryptionMethod === "age" ? "default" : "outline"}
              onClick={() => { setPassword(""); setNormalization("exact"); setDecryptionMethod("age") }}
              className="flex-1"
              disabled={isDecrypting}
            >
              Post-Quantum Encryption
            </Button>
          </div>
          {decryptionMethod === "age" && <AgeModeOptions value={ageMode} disabled={isDecrypting} onChange={mode => { setAgeKey(""); setPassword(""); setNormalization("exact"); setAgeMode(mode) }} />}
        </div>
      )}

      {/* Step 3: Enter Credentials */}
      {file && !decryptedBlob && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              3
            </div>
            <h3 className="font-semibold text-lg">
              {decryptionMethod === "password" ? "Enter password" : decryptionMethod === "pgp" ? "Enter PGP private key" : ageMode === "password" ? "Enter age password" : ageMode === "both" ? "Enter hybrid age key and file password" : "Enter hybrid age private key"}
            </h3>
          </div>
          {decryptionMethod === "password" ? (
            <PasswordInput
              value={password}
              onChange={value => { setPassword(value); setNormalization("exact") }}
              disabled={isDecrypting}
              placeholder="Enter your password"
              showGuidance={false}
            />
          ) : decryptionMethod === "age" ? (
            <div className="space-y-4">
              {ageMode !== "password" && <AgeKeyInput key={ageMode} value={ageKey} onChange={setAgeKey} disabled={isDecrypting} kind="private" />}
              {ageMode !== "key" && <PasswordInput value={password} onChange={value => { setPassword(value); setNormalization("exact") }} disabled={isDecrypting}
                placeholder="Enter age file password" showGuidance={false} />}
            </div>
          ) : (
            <div className="space-y-3">
              <PGPKeyInput
                value={pgpKey}
                onChange={setPgpKey}
                disabled={isDecrypting}
                placeholder="Paste your PGP private key here"
                keyKind="private"
              />
              <div>
                <label className="text-sm font-medium text-muted-foreground mb-2 block">
                  Private Key Passphrase (if encrypted)
                </label>
                <PasswordInput
                  value={pgpPassphrase}
                  onChange={setPgpPassphrase}
                  disabled={isDecrypting}
                  placeholder="Enter your private key passphrase (leave empty if not encrypted)"
                  showGuidance={false}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {file && !decryptedBlob && (decryptionMethod === "password" || (decryptionMethod === "age" && ageMode !== "key")) && /[^\x00-\x7F]/.test(password) && (
        <details className="text-sm border rounded-lg p-3">
          <summary className="cursor-pointer">Unicode password recovery (optional)</summary>
          <p className="mt-2 text-xs text-muted-foreground">Try exact input first. If the original password used a different Unicode representation, you can explicitly select NFC or NFD for this decryption attempt only. The file format and encryption behavior remain unchanged.</p>
          <label className="block mt-2">
            Password encoding
            <select className="block w-full mt-1 rounded border bg-background p-2" disabled={isDecrypting}
              value={normalization} onChange={event => setNormalization(event.target.value as PasswordNormalization)}>
              <option value="exact">Exact input (default)</option>
              <option value="NFC">NFC (composed)</option>
              <option value="NFD">NFD (decomposed)</option>
            </select>
          </label>
        </details>
      )}

      {/* Step 4: Decrypt */}
      {file && !decryptedBlob && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              4
            </div>
            <h3 className="font-semibold text-lg">Decrypt file</h3>
          </div>
          <Button
            onClick={handleDecrypt}
            disabled={
              isDecrypting || (decryptionMethod === "password" && !password) || (decryptionMethod === "pgp" && !pgpKey) || (decryptionMethod === "age" && ((ageMode !== "password" && !ageKey) || (ageMode !== "key" && !password)))
            }
            className="w-full"
            size="lg"
          >
            <Key className="w-4 h-4 mr-2" />
            {isDecrypting ? `Decrypting... ${progress}%` : "Decrypt File"}
          </Button>
        </div>
      )}

      {/* Download Decrypted File */}
      {decryptedBlob && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-semibold text-lg mb-1">✓ Decryption Complete</p>
              <p className="text-sm text-muted-foreground">Your file has been decrypted successfully</p>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
                Decryption verifies integrity, not that the file is safe to open or who sent it. Treat unexpected
                files as untrusted.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button onClick={handleDownload} size="lg" className="flex-1">
              <Download className="w-4 h-4 mr-2" />
              Download Decrypted File
            </Button>
            <Button onClick={handleReset} variant="outline" size="lg">
              Decrypt Another
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
