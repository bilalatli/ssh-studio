import { useState } from 'react'
import { Copy, Fingerprint, Hash } from 'lucide-react'
import { toast } from 'sonner'
import { App, type FingerprintResult } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ToolPage } from './tool-page'

export function KeyFingerprintView() {
  const [pub, setPub] = useState('')
  const [result, setResult] = useState<FingerprintResult | null>(null)
  const [busy, setBusy] = useState(false)

  async function compute() {
    setBusy(true)
    try {
      const r = await App.ComputeKeyFingerprint({ publicKey: pub } as never)
      setResult(r)
    } finally {
      setBusy(false)
    }
  }

  async function copyToClipboard(text: string, label: string) {
    try {
      await App.CopyToClipboard(text)
      toast.success(`${label} copied`)
    } catch {
      toast.error('Copy failed')
    }
  }

  return (
    <ToolPage
      title="Key Fingerprint"
      icon={<Fingerprint className="h-5 w-5" />}
      description="Paste a public key (id_*.pub style) to get its SHA256 + MD5 fingerprints — handy for verifying known_hosts entries."
    >
      <section className="rounded-lg border bg-card p-4 space-y-3">
        <Textarea
          rows={6}
          spellCheck={false}
          className="font-mono text-xs"
          value={pub}
          onChange={(e) => setPub(e.target.value)}
          placeholder="ssh-ed25519 AAAA… user@host"
        />
        <Button onClick={compute} disabled={busy || !pub.trim()}>
          <Hash className="mr-2 h-4 w-4" /> Compute fingerprint
        </Button>
      </section>

      {result && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          {result.error ? (
            <p className="text-sm text-destructive">{result.error}</p>
          ) : (
            <>
              <div className="grid grid-cols-[120px_1fr] gap-2 text-sm">
                <span className="text-muted-foreground">Algorithm</span>
                <span className="font-mono">{result.algorithm}</span>
                {result.comment && (
                  <>
                    <span className="text-muted-foreground">Comment</span>
                    <span className="font-mono">{result.comment}</span>
                  </>
                )}
              </div>
              <FingerRow label="SHA256" value={result.sha256} onCopy={copyToClipboard} />
              <FingerRow label="MD5" value={result.md5} onCopy={copyToClipboard} />
            </>
          )}
        </section>
      )}
    </ToolPage>
  )
}

function FingerRow({ label, value, onCopy }: { label: string; value: string; onCopy: (v: string, l: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 text-xs text-muted-foreground">{label}</span>
      <code className="flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">{value}</code>
      <Button size="icon" variant="ghost" onClick={() => onCopy(value, label)}>
        <Copy className="h-3.5 w-3.5" />
      </Button>
    </div>
  )
}
