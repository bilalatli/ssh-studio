import { useState } from 'react'
import { Globe, Loader2, Plus, Send, Trash2 } from 'lucide-react'
import { App, type HTTPHeader, type HTTPResponseDTO } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToolPage } from './tool-page'

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

export function CurlTesterView() {
  const [method, setMethod] = useState('GET')
  const [url, setUrl] = useState('http://localhost:8080/')
  const [headers, setHeaders] = useState<HTTPHeader[]>([])
  const [body, setBody] = useState('')
  const [ignoreTls, setIgnoreTls] = useState(false)
  const [followRedir, setFollowRedir] = useState(true)
  const [timeout, setTimeoutMs] = useState('30000')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<HTTPResponseDTO | null>(null)

  function setHeader(i: number, patch: Partial<HTTPHeader>) {
    setHeaders((h) => h.map((row, idx) => (idx === i ? { ...row, ...patch } : row)))
  }
  function addHeader() {
    setHeaders((h) => [...h, { name: '', value: '' } as HTTPHeader])
  }
  function removeHeader(i: number) {
    setHeaders((h) => h.filter((_, idx) => idx !== i))
  }

  async function send() {
    setBusy(true)
    try {
      const r = await App.RunHTTPRequest({
        method,
        url,
        headers,
        body,
        timeoutMs: parseInt(timeout, 10) || 30000,
        ignoreTls,
        followRedir,
      } as never)
      setResult(r)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolPage
      title="cURL Tester"
      icon={<Globe className="h-5 w-5" />}
      description="Send HTTP requests with custom method, headers, body. Useful for end-to-end testing of forwarded HTTP services."
    >
      <section className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-[140px_1fr_auto] gap-2">
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
          <Button onClick={send} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            Send
          </Button>
        </div>
      </section>

      <section className="rounded-lg border bg-card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Headers</h3>
          <Button size="sm" variant="outline" onClick={addHeader}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add
          </Button>
        </div>
        <div className="space-y-2">
          {headers.length === 0 && (
            <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
              No custom headers.
            </p>
          )}
          {headers.map((h, i) => (
            <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
              <Input placeholder="Name" value={h.name} onChange={(e) => setHeader(i, { name: e.target.value })} />
              <Input placeholder="Value" value={h.value} onChange={(e) => setHeader(i, { value: e.target.value })} />
              <Button size="icon" variant="ghost" onClick={() => removeHeader(i)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border bg-card p-4">
        <h3 className="mb-2 text-sm font-semibold">Body</h3>
        <Textarea
          rows={6}
          spellCheck={false}
          className="font-mono text-xs"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder='{"hello": "world"}'
        />
      </section>

      <section className="grid grid-cols-1 gap-3 rounded-lg border bg-card p-4 sm:grid-cols-3">
        <ToggleRow label="Follow redirects" value={followRedir} onChange={setFollowRedir} />
        <ToggleRow label="Ignore TLS errors" value={ignoreTls} onChange={setIgnoreTls} />
        <Field label="Timeout (ms)">
          <Input type="number" value={timeout} onChange={(e) => setTimeoutMs(e.target.value)} />
        </Field>
      </section>

      {result && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className={result.error ? 'text-destructive' : 'text-emerald-500'}>
              {result.error ? `Error · ${result.error}` : `${result.status} ${result.statusText}`}
            </span>
            <span className="text-xs text-muted-foreground">
              {result.durationMs} ms · {result.bodyBytes} B
            </span>
            {result.finalUrl && result.finalUrl !== url && (
              <span className="text-xs text-muted-foreground">→ {result.finalUrl}</span>
            )}
          </div>
          {result.headers && result.headers.length > 0 && (
            <details className="rounded-md border bg-muted/40 p-2">
              <summary className="cursor-pointer text-xs font-semibold">
                Response headers ({result.headers.length})
              </summary>
              <ul className="mt-2 space-y-0.5 font-mono text-[11px]">
                {result.headers.map((h, i) => (
                  <li key={i}>
                    <span className="text-muted-foreground">{h.name}:</span> {h.value}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {result.body && (
            <pre className="max-h-96 overflow-auto rounded-md bg-black/30 p-3 font-mono text-[11px] text-foreground/90">
              {result.body}
            </pre>
          )}
        </section>
      )}
    </ToolPage>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border p-3">
      <Label className="text-xs">{label}</Label>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  )
}
