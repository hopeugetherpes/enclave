"use client"

import { useEffect, useState } from "react"
import { Shield, Lock, Key, Info, Mail, Lightbulb } from "lucide-react"
import { EncryptionTab } from "@/components/encryption-tab"
import { DecryptionTab } from "@/components/decryption-tab"
import { AboutDialog } from "@/components/about-dialog"

const androidEdition = process.env.NEXT_PUBLIC_ENCLAVE_ANDROID === "1"
const desktopEdition = process.env.NEXT_PUBLIC_ENCLAVE_DESKTOP === "1"

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"encrypt" | "decrypt">("encrypt")
  const [showAbout, setShowAbout] = useState(false)
  const [theme, setTheme] = useState<"dark" | "light">("dark")
  const [rendererReady, setRendererReady] = useState(false)

  useEffect(() => {
    // Only the appearance choice is stored; no file, key or password is persisted.
    // The standalone HTML may be opened with browser storage disabled.
    try {
      if (localStorage.getItem("enclave-theme") === "light") {
        document.documentElement.classList.remove("dark")
        setTheme("light")
      }
    } catch {}
    // The local Android HTML can be visible before React has attached handlers.
    if (androidEdition) setRendererReady(true)
  }, [])

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark"
    document.documentElement.classList.toggle("dark", next === "dark")
    setTheme(next)
    try { localStorage.setItem("enclave-theme", next) } catch {}
  }

  return (
    <div className="min-h-screen bg-background">
      {!desktopEdition && <a
        href="https://github.com/hopeugetherpes/enclave/blob/main/public/safari_libsodium_crypto.md"
        target="_blank"
        rel="noopener noreferrer"
        className="block w-full bg-neutral-600 px-4 py-2 text-center text-sm font-medium leading-5 text-white transition-colors hover:bg-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
      >
        Safari and browsers on iPhone may fail on large files because of WebKit memory limits.
      </a>}

      {/* Header */}
      <header className="border-b border-border">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="font-bold text-xl">🔒 Enclave</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              <Lightbulb className="h-5 w-5" aria-hidden="true" />
            </button>
            <a
              href="https://pgp-offline.anatole.co"
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted-foreground hover:text-foreground transition-colors"
              title="PGP email"
              aria-label="Open PGP email"
            >
              <Mail width={16} height={16} aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setShowAbout(true)}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Info className="w-4 h-4" />
              About
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main data-enclave-ready={androidEdition ? String(rendererReady) : undefined} className={`container mx-auto px-4 ${androidEdition ? "py-6" : "py-12"} max-w-4xl`}>
        <div className="text-center mb-8">
          <h2 className={`${androidEdition ? "text-3xl" : "text-4xl"} font-bold mb-3 text-balance`}>Secure File Encryption</h2>
          <div className="text-muted-foreground text-lg space-y-1">
            <p>Encrypt and decrypt any file locally</p>
            <p>No application-imposed file limit. Your files and passwords never leave your device</p>
          </div>
        </div>

        {/* Privacy Notice */}
        {!desktopEdition && <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-8 flex items-start gap-3">
          <Shield className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <p className="font-medium text-foreground mb-1">100% Client-Side Processing</p>
            <p className="text-muted-foreground">
              Choose between Password, PGP Key, or Age for post-quantum encryption (this feature is experimental).
              Age supports a hybrid key, a symmetric file password, or both. Files, passwords, and keys are processed
              locally and are never uploaded by Enclave.
            </p>
          </div>
        </div>}

        {/* Tabs */}
        <div className="bg-muted rounded-lg p-1 flex gap-1 mb-8">
          <button
            disabled={androidEdition && !rendererReady}
            onClick={() => setActiveTab("encrypt")}
            className={`flex-1 py-3 px-4 rounded-md font-medium transition-all ${
              activeTab === "encrypt"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Lock className="w-4 h-4 inline mr-2" />
            Encryption
          </button>
          <button
            disabled={androidEdition && !rendererReady}
            onClick={() => setActiveTab("decrypt")}
            className={`flex-1 py-3 px-4 rounded-md font-medium transition-all ${
              activeTab === "decrypt"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Key className="w-4 h-4 inline mr-2" />
            Decryption
          </button>
        </div>

        {/* Tab Content */}
        <div className={`bg-card border border-border rounded-lg ${androidEdition ? "p-4 sm:p-8" : "p-8"}`}>
          {activeTab === "encrypt" ? <EncryptionTab /> : <DecryptionTab />}
        </div>

        {/* Footer */}
        <div className="mt-12 text-center text-sm text-muted-foreground">
          <div>
            <p>
              <a
                href="https://github.com/hopeugetherpes/enclave/blob/main/LICENSE"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:opacity-80 transition-opacity"
              >
                CC0
              </a>{" "}
              Enclave — Open source - public domain
            </p>
            {!desktopEdition && <p className="mt-1 text-xs" data-offline-download>
              <a
                href="/enclave.html"
                download="Enclave.html"
                className="text-primary hover:opacity-80 transition-opacity underline underline-offset-2"
                aria-label="Download Enclave as a standalone offline HTML file"
              >
                Save offline .html
              </a>
            </p>}
            <p className="mt-1 text-xs">
              <a
                href="https://github.com/hopeugetherpes/enclave/blob/main/PRIVACY.md"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:opacity-80 transition-opacity underline underline-offset-2"
              >
                Privacy &amp; threat model
              </a>
            </p>
          </div>
        </div>
      </main>

      {/* About Dialog */}
      <AboutDialog open={showAbout} onOpenChange={setShowAbout} />
    </div>
  )
}
