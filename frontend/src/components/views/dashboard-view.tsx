import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderTree,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  Shield,
  Server,
  TerminalSquare,
  Upload,
  AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { App, type DashboardStats, type MigrationPlan } from '@/lib/api'
import { useAppStore } from '@/store/app-store'
import { useTerminalStore } from '@/store/terminal-store'
import { formatError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function DashboardView() {
  const refreshWs = useAppStore((s) => s.refreshWorkspaces)
  const showConnections = useAppStore((s) => s.showConnections)
  const activeSessions = useTerminalStore((s) => s.tabs.length)

  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [plan, setPlan] = useState<MigrationPlan | null>(null)
  const [loading, setLoading] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const [lastBackup, setLastBackup] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p] = await Promise.all([App.GetDashboardStats(), App.GetMigrationPlan()])
      setStats(s)
      setPlan(p)
    } catch (e) {
      toast.error('Dashboard refresh failed', { description: formatError(e) })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  async function fixIncludeDirective() {
    try {
      await App.EnsureIncludeDirective()
      toast.success('Include directive added to ~/.ssh/config')
      await reload()
    } catch (e) {
      toast.error('Could not update ~/.ssh/config', { description: formatError(e) })
    }
  }

  async function applyMigration() {
    setMigrating(true)
    try {
      const backup = await App.ApplyMigration()
      setLastBackup(backup)
      toast.success('Migration complete', { description: `Backup: ${backup}` })
      setWizardOpen(false)
      await refreshWs()
      await reload()
    } catch (e) {
      toast.error('Migration failed', { description: formatError(e) })
    } finally {
      setMigrating(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <h1 className="text-lg font-semibold">Dashboard</h1>
        <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>
          <RefreshCw className={cn('mr-2 h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
      </header>

      <div className="flex-1 overflow-auto p-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatCard
              icon={<FolderTree className="h-5 w-5" />}
              label="Workspaces"
              value={stats?.workspaceCount ?? 0}
              tone="primary"
            />
            <StatCard
              icon={<Server className="h-5 w-5" />}
              label="SSH hosts"
              value={stats?.hostCount ?? 0}
              tone="emerald"
            />
            <StatCard
              icon={<KeyRound className="h-5 w-5" />}
              label="SSH keys"
              value={stats?.keyCount ?? 0}
              tone="amber"
            />
            <StatCard
              icon={<TerminalSquare className="h-5 w-5" />}
              label="Active sessions"
              value={activeSessions}
              tone="sky"
              onClick={activeSessions > 0 ? showConnections : undefined}
            />
          </section>

          <section className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Health checks
            </h2>
            <div className="space-y-2">
              <HealthRow
                ok={!!stats?.hasIncludeDirective}
                title="Include directive in ~/.ssh/config"
                okBody={
                  <>
                    OpenSSH is loading workspace files via{' '}
                    <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
                      Include config.d/*/*.sshconfig
                    </code>
                    .
                  </>
                }
                badBody={
                  <>
                    The include line is missing — OpenSSH won't pick up workspace configs
                    until it's added back to <code>~/.ssh/config</code>.
                  </>
                }
                action={
                  !stats?.hasIncludeDirective && (
                    <Button size="sm" onClick={fixIncludeDirective}>
                      <Shield className="mr-1.5 h-3.5 w-3.5" />
                      Add directive
                    </Button>
                  )
                }
              />

              <HealthRow
                ok={!planHasItems(plan)}
                neutralWhenOk
                title="External SSH configs outside workspaces"
                okBody="No drift detected — every host lives under a workspace."
                badBody={
                  <>
                    Found{' '}
                    <strong className="text-foreground">
                      {plan?.hosts?.length ?? 0} host(s)
                    </strong>{' '}
                    and{' '}
                    <strong className="text-foreground">
                      {plan?.orphanFiles?.length ?? 0} orphan file(s)
                    </strong>{' '}
                    outside the managed workspace tree. Move them into the{' '}
                    <code>{plan?.targetWorkspace || 'default'}</code> workspace to keep
                    everything in one place.
                  </>
                }
                action={
                  planHasItems(plan) && (
                    <Button size="sm" onClick={() => setWizardOpen(true)}>
                      <Upload className="mr-1.5 h-3.5 w-3.5" />
                      Review migration…
                    </Button>
                  )
                }
              />
            </div>
          </section>

          {lastBackup && (
            <section className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <div className="space-y-0.5">
                  <p className="font-medium text-emerald-500">Migration backup created</p>
                  <p className="break-all font-mono text-[11px] text-muted-foreground">
                    {lastBackup}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    If anything went wrong, restore from this zip via{' '}
                    <strong>Tools → Backup &amp; Restore</strong>.
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="rounded-lg border bg-card p-4">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Layers className="h-4 w-4" /> What now?
            </h3>
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li>· Pick a workspace from the sidebar to manage hosts and keys.</li>
              <li>· Open any host in a real terminal via the green icon next to the row.</li>
              <li>· Use Tools to verify both ends of a port-forward.</li>
            </ul>
          </section>
        </div>
      </div>

      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5" /> Migrate external SSH configs
            </DialogTitle>
            <DialogDescription>
              The hosts and files below currently live outside the workspace tree.
              Migration appends them to the{' '}
              <strong>{plan?.targetWorkspace ?? 'default'}</strong> workspace,
              strips Host blocks from <code>~/.ssh/config</code>, and removes orphan
              files in <code>~/.ssh/config.d/</code>.
              {' '}
              <code>Include config.d/*/*.sshconfig</code> is then placed as the
              first directive of <code>~/.ssh/config</code> so workspace files
              are loaded before any later <code>Host *</code> globals — and the
              line is never copied into workspace configs (that would cause
              OpenSSH's recursive-include error).
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[50vh] space-y-4 overflow-auto pr-1">
            <PlanSection title="Hosts to move" empty="None.">
              {plan?.hosts?.map((h, i) => (
                <li key={i} className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-1.5 text-xs">
                  <span className="font-mono">{h.pattern}</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {h.sourcePath}
                  </span>
                </li>
              ))}
            </PlanSection>
            <PlanSection title="Source files to remove" empty="None.">
              {plan?.orphanFiles?.map((f) => (
                <li
                  key={f}
                  className="break-all rounded-md bg-muted/40 px-3 py-1.5 font-mono text-[11px]"
                >
                  {f}
                </li>
              ))}
            </PlanSection>
            {plan?.stripFromMainConfig && (
              <PlanSection title="Modifications to ~/.ssh/config" empty="None.">
                <li className="rounded-md bg-muted/40 px-3 py-1.5 font-mono text-[11px]">
                  {plan.mainConfigPath} — Host blocks removed, globals + Include kept
                </li>
              </PlanSection>
            )}
          </div>

          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="font-medium text-amber-500">A full backup is taken first.</p>
                <p className="text-muted-foreground">
                  Before any change, the entire <code>~/.ssh</code> directory is zipped
                  to <code>ssh_backup_pre-migrate_&lt;timestamp&gt;.zip</code>. The path
                  is shown after the migration completes — keep it until you're sure
                  everything still works.
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setWizardOpen(false)} disabled={migrating}>
              Cancel
            </Button>
            <Button onClick={applyMigration} disabled={migrating || !planHasItems(plan)}>
              {migrating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Backing up…
                </>
              ) : (
                <>
                  <ArrowRight className="mr-2 h-4 w-4" /> Backup &amp; migrate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function planHasItems(p: MigrationPlan | null | undefined): boolean {
  if (!p) return false
  return (p.hosts?.length ?? 0) > 0 || (p.orphanFiles?.length ?? 0) > 0
}

interface StatCardProps {
  icon: React.ReactNode
  label: string
  value: number
  tone: 'primary' | 'emerald' | 'amber' | 'sky'
  onClick?: () => void
}
function StatCard({ icon, label, value, tone, onClick }: StatCardProps) {
  const ring: Record<StatCardProps['tone'], string> = {
    primary: 'bg-primary/10 text-primary',
    emerald: 'bg-emerald-500/15 text-emerald-500',
    amber: 'bg-amber-500/15 text-amber-500',
    sky: 'bg-sky-500/15 text-sky-500',
  }
  const Tag = onClick ? 'button' : ('div' as const)
  return (
    <Tag
      onClick={onClick}
      className={cn(
        'flex flex-col gap-2 rounded-lg border bg-card p-4 text-left transition-colors',
        onClick && 'cursor-pointer hover:bg-accent',
      )}
    >
      <div className={cn('flex h-9 w-9 items-center justify-center rounded-md', ring[tone])}>
        {icon}
      </div>
      <span className="text-3xl font-semibold leading-none">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </Tag>
  )
}

interface HealthRowProps {
  ok: boolean
  neutralWhenOk?: boolean
  title: string
  okBody: React.ReactNode
  badBody: React.ReactNode
  action?: React.ReactNode | false
}
function HealthRow({ ok, neutralWhenOk, title, okBody, badBody, action }: HealthRowProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border p-4',
        ok
          ? neutralWhenOk
            ? 'border-border bg-card/40'
            : 'border-emerald-500/40 bg-emerald-500/10'
          : 'border-amber-500/40 bg-amber-500/10',
      )}
    >
      <div
        className={cn(
          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
          ok
            ? neutralWhenOk
              ? 'bg-muted text-muted-foreground'
              : 'bg-emerald-500/20 text-emerald-500'
            : 'bg-amber-500/20 text-amber-500',
        )}
      >
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted-foreground">{ok ? okBody : badBody}</div>
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}

interface PlanSectionProps {
  title: string
  empty: string
  children?: React.ReactNode
}
function PlanSection({ title, empty, children }: PlanSectionProps) {
  const items = Array.isArray(children) ? children : children ? [children] : []
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed p-2 text-center text-[11px] text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="space-y-1">{items}</ul>
      )}
    </div>
  )
}
