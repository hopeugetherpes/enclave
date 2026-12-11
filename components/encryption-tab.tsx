"use client"

import { useState } from "react"
import { FileUpload } from "@/components/file-upload"
import { PasswordInput, isStrongPassword } from "@/components/password-input"
import { AgeModeOptions } from "@/components/age-mode-options"
import { AgeMode, encryptAgePasswordFile, encryptAgeDualFile } from "@/lib/age"
import { AgeKeyInput } from "@/components/age-key-input"
import { PGPKeyInput } from "@/components/pgp-key-input"
import { FeaturesPanel } from "@/components/features-panel"
import { Button } from "@/components/ui/button"
import { Lock, Download } from "lucide-react"
import { encryptFile } from "@/lib/crypto"
import { downloadBlob, encryptedDownloadName } from "@/lib/download"

export function EncryptionTab() {
  const [file, setFile] = useState<File | null>(null)
  const [encryptionMethod, setEncryptionMethod] = useState<"password" | "pgp" | "age">("password")
  const [password, setPassword] = useState("")
  const [pgpKey, setPgpKey] = useState("")
  const [ageKey, setAgeKey] = useState("")
  const [ageMode, setAgeMode] = useState<AgeMode>("key")
  const [isEncrypting, setIsEncrypting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [keepOriginalName, setKeepOriginalName] = useState(false)
  const [encryptedBlob, setEncryptedBlob] = useState<Blob | null>(null)

  const handleEncrypt = async () => {
    if (
      !file ||
      (encryptionMethod === "password" && !isStrongPassword(password)) ||
      (encryptionMethod === "pgp" && !pgpKey) || (encryptionMethod === "age" && ((ageMode !== "password" && !ageKey) || (ageMode !== "key" && !isStrongPassword(password))))
    ) {
      return
    }

    setIsEncrypting(true)
    setProgress(0)

    try {
      const result = encryptionMethod === "age" && ageMode === "password"
        ? await encryptAgePasswordFile(file, password, setProgress)
        : encryptionMethod === "age" && ageMode === "both"
          ? await encryptAgeDualFile(file, ageKey, password, setProgress)
          : await encryptFile(
        file,
        encryptionMethod === "password" ? password : encryptionMethod === "pgp" ? pgpKey : ageKey,
        encryptionMethod,
        (p) => setProgress(p),
      )
      setEncryptedBlob(result)
    } catch (error) {
      alert("Encryption failed: " + (error instanceof Error ? error.message : "Unknown error"))
    } finally {
      setPassword("")
      setAgeKey("")
      setIsEncrypting(false)
    }
  }

  const handleDownload = () => {
    if (!encryptedBlob || !file) return
    downloadBlob(encryptedBlob, encryptedDownloadName(file.name, encryptionMethod === "age" ? ageMode === "both" ? "age.age" : "age" : "encrypted", keepOriginalName))
  }

  const handleReset = () => {
    setFile(null)
    setPassword("")
    setAgeKey("")
    setPgpKey("")
    setKeepOriginalName(false)
    setEncryptedBlob(null)
    setProgress(0)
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
          <h3 className="font-semibold text-lg">Choose a file to encrypt</h3>
        </div>
        <FileUpload file={file} onFileSelect={setFile} disabled={isEncrypting || !!encryptedBlob} />
        {!file && (
          <div className="mt-6">
            <FeaturesPanel />
          </div>
        )}
      </div>

      {/* Step 2: Encryption Method */}
      {file && !encryptedBlob && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              2
            </div>
            <h3 className="font-semibold text-lg">Select encryption method</h3>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant={encryptionMethod === "password" ? "default" : "outline"}
              onClick={() => { setAgeKey(""); setPassword(""); setEncryptionMethod("password") }}
              className="flex-1"
              disabled={isEncrypting}
            >
              Password
            </Button>
            <Button
              variant={encryptionMethod === "pgp" ? "default" : "outline"}
              onClick={() => { setAgeKey(""); setPassword(""); setEncryptionMethod("pgp") }}
              className="flex-1"
              disabled={isEncrypting}
            >
              PGP Key
            </Button>
            <Button
              variant={encryptionMethod === "age" ? "default" : "outline"}
              onClick={() => { setPassword(""); setEncryptionMethod("age") }}
              className="flex-1"
              disabled={isEncrypting}
            >
              Post-Quantum Encryption
            </Button>
          </div>
          {encryptionMethod === "age" && <AgeModeOptions value={ageMode} disabled={isEncrypting} onChange={mode => { setAgeKey(""); setPassword(""); setAgeMode(mode) }} />}
        </div>
      )}

      {/* Step 3: Enter Credentials */}
      {file && !encryptedBlob && (
        <div>
          {encryptionMethod === "pgp" && (
            <p className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-foreground" role="note">
              In light of <a href="https://www.anthropic.com/news/joint-statement-cryptography" target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">recent developments</a>, we recommend you against using PGP to encrypt your files
            </p>
          )}
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              3
            </div>
            <h3 className="font-semibold text-lg">
              {encryptionMethod === "password" ? "Enter password" : encryptionMethod === "pgp" ? "Enter PGP public key" : ageMode === "password" ? "Enter age password" : ageMode === "both" ? "Enter hybrid age key and file password" : "Enter hybrid age public key"}
            </h3>
          </div>
          {encryptionMethod === "password" ? (
            <PasswordInput
              value={password}
              onChange={setPassword}
              disabled={isEncrypting}
              placeholder="Enter a strong password"
            />
          ) : encryptionMethod === "age" ? (
            <div className="space-y-4">
              {ageMode !== "password" && <AgeKeyInput key={ageMode} value={ageKey} onChange={setAgeKey} disabled={isEncrypting} kind="public" />}
              {ageMode !== "key" && <PasswordInput value={password} onChange={setPassword} disabled={isEncrypting}
                placeholder="Enter age file password" showGuidance={true} />}
            </div>
          ) : (
            <PGPKeyInput
              value={pgpKey}
              onChange={setPgpKey}
              disabled={isEncrypting}
              placeholder="Paste your PGP public key here"
              keyKind="public"
            />
          )}
        </div>
      )}

      {/* Step 4: Encrypt */}
      {file && !encryptedBlob && (
        <div>
          <div className="flex items-center gap-3 mb-4">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: "#36b3fd", color: "white" }}
            >
              4
            </div>
            <h3 className="font-semibold text-lg">Encrypt file</h3>
          </div>
          <Button
            onClick={handleEncrypt}
            disabled={
              isEncrypting ||
              (encryptionMethod === "password" && !isStrongPassword(password)) ||
              (encryptionMethod === "pgp" && !pgpKey) || (encryptionMethod === "age" && ((ageMode !== "password" && !ageKey) || (ageMode !== "key" && !isStrongPassword(password))))
            }
            className="w-full"
            size="lg"
          >
            <Lock className="w-4 h-4 mr-2" />
            {isEncrypting ? `Encrypting... ${progress}%` : "Encrypt File"}
          </Button>
        </div>
      )}

      {/* Download Encrypted File */}
      {encryptedBlob && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-semibold text-lg mb-1">✓ Encryption Complete</p>
              <p className="text-sm text-muted-foreground">Your file has been encrypted successfully</p>
            </div>
          </div>
          <label className="block text-sm mb-3">
            <input type="checkbox" className="mr-2" checked={keepOriginalName} onChange={event => setKeepOriginalName(event.target.checked)} />
            Include the original filename in the encrypted download (reveals it to anyone who can see the file).
          </label>
          {encryptionMethod === "age" && <p className="text-xs text-muted-foreground mb-3">Age does not store the original filename inside the ciphertext. Keep it separately if you need it later.</p>}
          <div className="flex gap-3">
            <Button onClick={handleDownload} size="lg" className="flex-1">
              <Download className="w-4 h-4 mr-2" />
              Download Encrypted File
            </Button>
            <Button onClick={handleReset} variant="outline" size="lg">
              Encrypt Another
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
