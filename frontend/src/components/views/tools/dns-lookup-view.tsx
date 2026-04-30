import { useState } from 'react'
import { Loader2, Search, Globe2 } from 'lucide-react'
import { App, type DNSResult } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToolPage } from './tool-page'

const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS']

export function DnsLookupView() {
  const [name, setName] = useState('example.com')
  const [type, setType] = useState('A')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<DNSResult | null>(null)

  async function lookup() {
    setBusy(true)
    try {
      const r = await App.RunDNSLookup({ name, type } as never)
      setResult(r)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolPage
      title="DNS Lookup"
      icon={<Globe2 className="h-5 w-5" />}
      description="Resolve names through the system resolver. Useful for validating Host directives that use hostnames instead of IPs."
    >
      <section className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-[1fr_140px_auto] gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="example.com" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Type</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button onClick={lookup} disabled={busy || !name.trim()} className="w-full">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Lookup
            </Button>
          </div>
        </div>
      </section>

      {result && (
        <section className="rounded-lg border bg-card p-4">
          {result.error ? (
            <p className="text-sm text-destructive">{result.error}</p>
          ) : result.records && result.records.length > 0 ? (
            <ul className="space-y-1 font-mono text-xs">
              {result.records.map((r, i) => (
                <li key={i} className="flex items-center gap-3 rounded-md bg-muted/40 px-3 py-1.5">
                  <span className="w-12 text-muted-foreground">{r.type}</span>
                  <span className="break-all">{r.value}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No records.</p>
          )}
        </section>
      )}
    </ToolPage>
  )
}
