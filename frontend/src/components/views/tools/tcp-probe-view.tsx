import { useState } from 'react'
import { CheckCircle2, Loader2, Search, XCircle, Activity } from 'lucide-react'
import { App, type ProbeResult } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToolPage } from './tool-page'

export function TcpProbeView() {
  const [host, setHost] = useState('localhost')
  const [port, setPort] = useState('22')
  const [timeout, setTimeoutMs] = useState('5000')
  const [network, setNetwork] = useState<'tcp' | 'tcp4' | 'tcp6'>('tcp')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ProbeResult | null>(null)

  async function run() {
    const p = parseInt(port, 10)
    const t = parseInt(timeout, 10)
    setBusy(true)
    try {
      const r = await App.RunTCPProbe({ host, port: p, timeoutMs: t, network } as never)
      setResult(r)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolPage
      title="TCP Probe"
      icon={<Activity className="h-5 w-5" />}
      description="Quick connect-and-disconnect test to confirm a TCP endpoint is reachable. Reports latency."
    >
      <section className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px_120px_120px_auto]">
          <Field label="Host"><Input value={host} onChange={(e) => setHost(e.target.value)} /></Field>
          <Field label="Port"><Input type="number" value={port} onChange={(e) => setPort(e.target.value)} /></Field>
          <Field label="Timeout (ms)"><Input type="number" value={timeout} onChange={(e) => setTimeoutMs(e.target.value)} /></Field>
          <Field label="Network">
            <Select value={network} onValueChange={(v) => setNetwork(v as typeof network)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tcp">tcp</SelectItem>
                <SelectItem value="tcp4">tcp4</SelectItem>
                <SelectItem value="tcp6">tcp6</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button onClick={run} disabled={busy} className="w-full">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Probe
            </Button>
          </div>
        </div>
      </section>

      {result && (
        <section className={result.success
          ? 'rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4'
          : 'rounded-lg border border-destructive/40 bg-destructive/10 p-4'}>
          <div className="flex items-center gap-2 font-medium">
            {result.success ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
            {result.success ? 'Reachable' : 'Unreachable'}
            <span className="ml-auto text-sm text-muted-foreground">{result.latencyMs} ms</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {result.resolved && (
              <>
                <dt className="text-muted-foreground">Resolved</dt>
                <dd className="font-mono">{result.resolved}</dd>
              </>
            )}
            {result.error && (
              <>
                <dt className="text-muted-foreground">Error</dt>
                <dd className="break-all font-mono text-destructive">{result.error}</dd>
              </>
            )}
          </dl>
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
