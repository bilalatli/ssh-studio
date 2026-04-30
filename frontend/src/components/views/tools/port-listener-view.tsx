import { useEffect, useState } from 'react'
import { Plug, Square, Radio } from 'lucide-react'
import { toast } from 'sonner'
import { App } from '@/lib/api'
import { useToolsStore, type ListenerEntry } from '@/store/tools-store'
import { formatError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToolPage } from './tool-page'

export function PortListenerView() {
  // Subscribe to the stable record, not Object.values(...). The latter would
  // return a new array reference every render and trip Zustand's strict
  // equality check, looping into React error #185.
  const listenersMap = useToolsStore((s) => s.listeners)
  const listeners = Object.values(listenersMap)
  const register = useToolsStore((s) => s.registerListener)
  const removeFromStore = useToolsStore((s) => s.removeListener)
  const hydrate = useToolsStore((s) => s.hydrate)

  const [network, setNetwork] = useState<'tcp' | 'tcp4' | 'tcp6'>('tcp')
  const [host, setHost] = useState('0.0.0.0')
  const [port, setPort] = useState('8080')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  async function start() {
    const p = parseInt(port, 10)
    if (!Number.isFinite(p)) {
      toast.error('Port must be a number')
      return
    }
    setBusy(true)
    try {
      const info = await App.StartTCPListener({ network, host, port: p } as never)
      register(info)
      toast.success(`Listening on ${info.address}`)
    } catch (e) {
      toast.error('Could not start listener', { description: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  async function stop(id: string) {
    try {
      await App.StopTCPListener(id)
      removeFromStore(id)
    } catch (e) {
      toast.error('Stop failed', { description: formatError(e) })
    }
  }

  return (
    <ToolPage
      title="Port Listener"
      icon={<Radio className="h-5 w-5" />}
      description="Open a TCP listener and watch incoming connections — useful for verifying that a RemoteForward actually reaches your machine."
    >
      <section className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr_120px_auto]">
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
          <Field label="Bind host">
            <Input value={host} onChange={(e) => setHost(e.target.value)} placeholder="0.0.0.0 or 127.0.0.1" />
          </Field>
          <Field label="Port">
            <Input value={port} onChange={(e) => setPort(e.target.value)} type="number" min={1} max={65535} />
          </Field>
          <div className="flex items-end">
            <Button onClick={start} disabled={busy} className="w-full">
              <Plug className="mr-2 h-4 w-4" /> Start
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Active listeners ({listeners.length})
        </h3>
        {listeners.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
            No listeners. Start one with the form above.
          </p>
        ) : (
          listeners.map((l) => <ListenerCard key={l.info.id} entry={l} onStop={() => stop(l.info.id)} />)
        )}
      </section>
    </ToolPage>
  )
}

function ListenerCard({ entry, onStop }: { entry: ListenerEntry; onStop: () => void }) {
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <div className="flex flex-col">
          <span className="font-mono text-sm">
            {entry.info.network} · {entry.info.address}
          </span>
          <span className="text-[11px] text-muted-foreground">
            started {new Date(entry.info.startedAt as unknown as string).toLocaleTimeString()}
          </span>
        </div>
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onStop}>
          <Square className="mr-1.5 h-3.5 w-3.5" /> Stop
        </Button>
      </div>
      <div className="max-h-72 overflow-auto bg-black/30 p-2 font-mono text-[11px]">
        {entry.events.length === 0 ? (
          <p className="p-2 text-center text-muted-foreground">Waiting for connections…</p>
        ) : (
          entry.events.map((ev, i) => <EventLine key={i} ev={ev} />)
        )}
      </div>
    </div>
  )
}

function EventLine({ ev }: { ev: ListenerEntry['events'][number] }) {
  const time = new Date(ev.time as unknown as string).toLocaleTimeString()
  if (ev.kind === 'accept') {
    return (
      <div className="text-emerald-400">
        [{time}] {ev.connId?.slice(0, 6)} ← {ev.remote}
      </div>
    )
  }
  if (ev.kind === 'data') {
    return (
      <div>
        <span className="text-sky-400">[{time}] {ev.connId?.slice(0, 6)} {ev.bytes} B</span>
        <span className="ml-2 whitespace-pre-wrap break-all text-foreground/90">{ev.text}</span>
      </div>
    )
  }
  if (ev.kind === 'close') {
    return (
      <div className="text-muted-foreground">
        [{time}] {ev.connId ? `${ev.connId.slice(0, 6)} closed` : 'listener closed'}
      </div>
    )
  }
  return <div className="text-destructive">[{time}] error: {ev.message}</div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  )
}
