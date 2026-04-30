import { useEffect, useState } from 'react'
import { Plug, Send, Square, Webhook, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { App, type HTTPHeader } from '@/lib/api'
import { useToolsStore, type WSEntry } from '@/store/tools-store'
import { formatError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ToolPage } from './tool-page'

export function WebSocketView() {
  // Subscribe to the stable record, not Object.values(...). The latter would
  // return a new array reference every render and trip Zustand's strict
  // equality check, looping into React error #185.
  const websocketsMap = useToolsStore((s) => s.websockets)
  const sessions = Object.values(websocketsMap)
  const register = useToolsStore((s) => s.registerWebSocket)
  const removeFromStore = useToolsStore((s) => s.removeWebSocket)
  const hydrate = useToolsStore((s) => s.hydrate)

  const [url, setUrl] = useState('ws://localhost:8080/ws')
  const [ignoreTls, setIgnoreTls] = useState(false)
  const [headers, setHeaders] = useState<HTTPHeader[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    hydrate()
  }, [hydrate])

  async function connect() {
    setBusy(true)
    try {
      const info = await App.StartWebSocket({ url, ignoreTls, headers } as never)
      register(info)
      toast.success('Connected', { description: info.url })
    } catch (e) {
      toast.error('Connect failed', { description: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  async function disconnect(id: string) {
    try {
      await App.StopWebSocket(id)
      removeFromStore(id)
    } catch (e) {
      toast.error('Disconnect failed', { description: formatError(e) })
    }
  }

  function addHeader() {
    setHeaders((h) => [...h, { name: '', value: '' } as HTTPHeader])
  }

  return (
    <ToolPage
      title="WebSocket Tester"
      icon={<Webhook className="h-5 w-5" />}
      description="Open a WebSocket connection and exchange text frames. Validate forwarded WS endpoints end-to-end."
    >
      <section className="rounded-lg border bg-card p-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="ws://… or wss://…" />
          <Button onClick={connect} disabled={busy}>
            <Plug className="mr-2 h-4 w-4" /> Connect
          </Button>
        </div>
        <div className="mt-3 flex items-center gap-3 text-xs">
          <Label className="flex items-center gap-2">
            <Switch checked={ignoreTls} onCheckedChange={setIgnoreTls} /> Ignore TLS errors
          </Label>
          <Button size="sm" variant="ghost" onClick={addHeader}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> Add header
          </Button>
        </div>
        {headers.length > 0 && (
          <div className="mt-2 space-y-2">
            {headers.map((h, i) => (
              <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                <Input placeholder="Name" value={h.name} onChange={(e) => setHeaders((hs) => hs.map((r, idx) => idx === i ? { ...r, name: e.target.value } : r))} />
                <Input placeholder="Value" value={h.value} onChange={(e) => setHeaders((hs) => hs.map((r, idx) => idx === i ? { ...r, value: e.target.value } : r))} />
                <Button size="icon" variant="ghost" onClick={() => setHeaders((hs) => hs.filter((_, idx) => idx !== i))}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Active connections ({sessions.length})
        </h3>
        {sessions.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground">
            No WebSocket sessions yet.
          </p>
        ) : (
          sessions.map((s) => (
            <WSCard key={s.info.id} entry={s} onDisconnect={() => disconnect(s.info.id)} />
          ))
        )}
      </section>
    </ToolPage>
  )
}

function WSCard({ entry, onDisconnect }: { entry: WSEntry; onDisconnect: () => void }) {
  const [outgoing, setOutgoing] = useState('')
  async function send() {
    if (!outgoing) return
    try {
      await App.SendWebSocketText(entry.info.id, outgoing)
      // Optimistically log the outgoing message — backend doesn't echo it back.
      useToolsStore.getState().appendWSEvent(entry.info.id, {
        kind: 'message',
        text: outgoing,
        bytes: outgoing.length,
        binary: false,
        time: new Date().toISOString() as never,
      } as never)
      setOutgoing('')
    } catch (e) {
      toast.error('Send failed', { description: formatError(e) })
    }
  }
  return (
    <div className="rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <span className="truncate font-mono text-sm">{entry.info.url}</span>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={onDisconnect}>
          <Square className="mr-1.5 h-3.5 w-3.5" /> Disconnect
        </Button>
      </div>
      <div className="max-h-72 overflow-auto bg-black/30 p-2 font-mono text-[11px]">
        {entry.events.length === 0 ? (
          <p className="p-2 text-center text-muted-foreground">No traffic yet.</p>
        ) : (
          entry.events.map((ev, i) => (
            <div key={i}>
              <span className={ev.kind === 'error' ? 'text-destructive' : ev.kind === 'open' ? 'text-emerald-400' : ev.kind === 'close' ? 'text-muted-foreground' : 'text-sky-400'}>
                [{new Date(ev.time as unknown as string).toLocaleTimeString()}] {ev.kind}
              </span>
              {ev.text && <span className="ml-2 whitespace-pre-wrap break-all">{ev.text}</span>}
              {ev.message && <span className="ml-2 text-destructive">{ev.message}</span>}
            </div>
          ))
        )}
      </div>
      <div className="flex items-center gap-2 border-t p-2">
        <Input
          value={outgoing}
          onChange={(e) => setOutgoing(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') send() }}
          placeholder="Type and press Enter to send…"
          className="font-mono text-xs"
        />
        <Button size="sm" onClick={send} disabled={!outgoing}>
          <Send className="mr-1.5 h-3.5 w-3.5" /> Send
        </Button>
      </div>
    </div>
  )
}
