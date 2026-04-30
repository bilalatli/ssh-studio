import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { type ConnectionTab } from '@/store/terminal-store'
import { Server } from 'lucide-react'

interface Props {
  tab: ConnectionTab | null
  onOpenChange: (v: boolean) => void
}

export function SshInfoDialog({ tab, onOpenChange }: Props) {
  const open = !!tab
  const ssh = tab?.ssh
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Server className="h-5 w-5" /> {tab?.title}
          </DialogTitle>
          <DialogDescription>
            Effective SSH configuration captured when this session started.
          </DialogDescription>
        </DialogHeader>
        {ssh ? (
          <div className="space-y-4 text-sm">
            <Section title="Target">
              <Row label="Workspace" value={ssh.workspace || '—'} />
              <Row label="Pattern" value={ssh.hostPattern || '—'} />
              <Row label="User" value={ssh.user || '—'} />
              <Row label="HostName" value={ssh.hostName || '—'} />
              <Row label="Port" value={ssh.port || '22'} />
            </Section>
            <Section title="Identity">
              {ssh.identityFile && ssh.identityFile.length > 0 ? (
                <ul className="space-y-1 font-mono text-xs">
                  {ssh.identityFile.map((p, i) => (
                    <li key={i} className="break-all rounded bg-muted px-2 py-1">
                      {p}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">No IdentityFile configured.</p>
              )}
            </Section>
            <ForwardSection title="Local Forward" entries={ssh.localForward} kind="local" />
            <ForwardSection title="Remote Forward" entries={ssh.remoteForward} kind="remote" />
            <ForwardSection title="Dynamic Forward" entries={ssh.dynamicForward} kind="dynamic" />
            {(ssh.proxyJump || ssh.proxyCommand) && (
              <Section title="Proxy">
                {ssh.proxyJump && <Row label="ProxyJump" value={ssh.proxyJump} />}
                {ssh.proxyCommand && <Row label="ProxyCommand" value={ssh.proxyCommand} />}
              </Section>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No SSH metadata for this tab.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <div className="space-y-1">{children}</div>
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-sm">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  )
}

function ForwardSection({
  title,
  entries,
  kind,
}: {
  title: string
  entries: string[] | undefined
  kind: 'local' | 'remote' | 'dynamic'
}) {
  if (!entries || entries.length === 0) return null
  return (
    <Section title={title}>
      <ul className="space-y-1 font-mono text-xs">
        {entries.map((e, i) => (
          <li key={i} className="rounded bg-muted px-2 py-1">
            {kind === 'dynamic' ? e : e}
          </li>
        ))}
      </ul>
    </Section>
  )
}
