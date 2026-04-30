import { useCallback, useEffect, useMemo, useState } from 'react'
import { Network, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { App, type LocalPort } from '@/lib/api'
import { formatError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToolPage } from './tool-page'

export function LocalPortsView() {
  const [ports, setPorts] = useState<LocalPort[]>([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await App.ListLocalPorts()
      setPorts(list ?? [])
    } catch (e) {
      toast.error('Could not list ports', { description: formatError(e) })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return ports
    return ports.filter((p) =>
      [p.protocol, p.localIp, String(p.localPort), p.process ?? '', String(p.pid)]
        .some((v) => v.toLowerCase().includes(q)),
    )
  }, [ports, filter])

  return (
    <ToolPage
      title="Local Listening Ports"
      icon={<Network className="h-5 w-5" />}
      description="Every TCP/UDP socket in LISTEN state on this machine, with the owning process when known."
    >
      <section className="flex items-center gap-2">
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by port, IP, process…"
          className="max-w-sm"
        />
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={loading ? 'mr-2 h-3.5 w-3.5 animate-spin' : 'mr-2 h-3.5 w-3.5'} />
          Refresh
        </Button>
        <span className="ml-auto text-xs text-muted-foreground">
          {filtered.length} of {ports.length}
        </span>
      </section>

      <section className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Proto</TableHead>
              <TableHead>Address</TableHead>
              <TableHead className="w-24">State</TableHead>
              <TableHead className="w-24">PID</TableHead>
              <TableHead>Process</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                  No matching sockets.
                </TableCell>
              </TableRow>
            )}
            {filtered.map((p, i) => (
              <TableRow key={i}>
                <TableCell className="font-mono text-xs">{p.protocol}</TableCell>
                <TableCell className="font-mono text-xs">
                  {p.localIp || '*'}:{p.localPort}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{p.state}</TableCell>
                <TableCell className="font-mono text-xs">{p.pid > 0 ? p.pid : '—'}</TableCell>
                <TableCell className="text-xs">{p.process || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </ToolPage>
  )
}
