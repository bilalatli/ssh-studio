import { useCallback, useEffect, useState } from 'react'
import {
  FolderOpen,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Copy,
  Pencil,
  MoreVertical,
  TerminalSquare,
} from 'lucide-react'
import { toast } from 'sonner'
import { App, type HostDTO, type WorkspaceConfigDTO } from '@/lib/api'
import { useAppStore } from '@/store/app-store'
import { formatError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { HostFormDialog } from '@/components/dialogs/host-form-dialog'
import { KeysTab } from '@/components/views/keys-tab'
import { WorkspaceKeygenDialog } from '@/components/dialogs/workspace-keygen-dialog'
import { useEnsureKeysDir } from '@/components/dialogs/ensure-keys-dir-provider'
import {
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { useTerminalStore } from '@/store/terminal-store'
import { useProfileStore } from '@/store/profile-store'
import { cn } from '@/lib/utils'

interface Props {
  name: string
}

interface HostFormState {
  open: boolean
  initial: HostDTO
  isNew: boolean
  index: number
  title: string
}

const emptyHost: HostDTO = {
  patterns: [],
  match: '',
  options: [],
  comments: [],
  convertValues: () => undefined,
} as unknown as HostDTO

export function WorkspaceView({ name }: Props) {
  const refreshWs = useAppStore((s) => s.refreshWorkspaces)
  const showWelcome = useAppStore((s) => s.showWelcome)
  const showConnections = useAppStore((s) => s.showConnections)
  const workspaces = useAppStore((s) => s.workspaces)
  const ws = workspaces.find((w) => w.name === name)
  const ensureKeysDir = useEnsureKeysDir()

  const openTerminal = useTerminalStore((s) => s.open)
  const terminalProfiles = useProfileStore((s) => s.profiles)
  const refreshProfiles = useProfileStore((s) => s.refresh)

  useEffect(() => {
    if (terminalProfiles.length === 0) refreshProfiles()
  }, [terminalProfiles.length, refreshProfiles])

  async function openHostInTerminal(host: HostDTO, profileId?: string) {
    const pattern = host.patterns?.[0]
    if (!pattern) {
      toast.error('Cannot open Match-only entries in terminal yet.')
      return
    }
    try {
      await openTerminal({
        profileId,
        sshTarget: { workspace: name, hostPattern: pattern } as never,
      })
      showConnections()
    } catch (e) {
      toast.error('Could not open terminal', { description: formatError(e) })
    }
  }

  async function openKeysFolder() {
    if (!ws) return
    if (await ensureKeysDir(ws.name, ws.keysDir)) {
      App.OpenPath(ws.keysDir)
    }
  }

  async function openKeygen() {
    if (!ws) return
    if (await ensureKeysDir(ws.name, ws.keysDir)) {
      setKeygenOpen(true)
    }
  }

  const [cfg, setCfg] = useState<WorkspaceConfigDTO | null>(null)
  const [loading, setLoading] = useState(false)
  const [keygenOpen, setKeygenOpen] = useState(false)
  const [deleteWsOpen, setDeleteWsOpen] = useState(false)
  const [pendingDeleteHost, setPendingDeleteHost] = useState<number | null>(null)
  const [pendingSave, setPendingSave] = useState<{
    next: WorkspaceConfigDTO
    resolve: (saved: boolean) => void
  } | null>(null)
  const [keysReloadKey, setKeysReloadKey] = useState(0)
  const [hostForm, setHostForm] = useState<HostFormState>({
    open: false,
    initial: emptyHost,
    isNew: true,
    index: -1,
    title: 'Add Host',
  })

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const c = await App.LoadWorkspaceConfig(name)
      setCfg(c)
    } catch (e) {
      toast.error('Failed to load workspace', { description: formatError(e) })
    } finally {
      setLoading(false)
    }
  }, [name])

  useEffect(() => {
    reload()
  }, [reload])

  async function persist(next: WorkspaceConfigDTO) {
    try {
      await App.SaveWorkspaceConfig(name, next)
      setCfg(next)
    } catch (e) {
      toast.error('Save failed', { description: formatError(e) })
      throw e
    }
  }

  // requestPersist gates persist behind a confirmation popup whenever the
  // about-to-be-saved config carries an Include directive. Workspace files are
  // loaded by ~/.ssh/config's Include line, so a nested Include trips OpenSSH
  // into a recursive-include error. Resolves true when the save was committed
  // and false when the user cancelled — callers use this to decide whether to
  // show a success toast or close the host form.
  async function requestPersist(next: WorkspaceConfigDTO): Promise<boolean> {
    if (!configHasInclude(next)) {
      try {
        await persist(next)
        return true
      } catch {
        return false
      }
    }
    return new Promise((resolve) => {
      setPendingSave({ next, resolve })
    })
  }

  async function confirmPendingSave() {
    if (!pendingSave) return
    const { next, resolve } = pendingSave
    setPendingSave(null)
    try {
      await persist(next)
      resolve(true)
    } catch {
      resolve(false)
    }
  }

  function cancelPendingSave() {
    if (!pendingSave) return
    pendingSave.resolve(false)
    setPendingSave(null)
  }

  function openAdd() {
    setHostForm({
      open: true,
      initial: blankHost(),
      isNew: true,
      index: -1,
      title: 'Add host',
    })
  }

  function openEdit(idx: number) {
    if (!cfg) return
    setHostForm({
      open: true,
      initial: cloneHost(cfg.hosts[idx]),
      isNew: false,
      index: idx,
      title: 'Edit host',
    })
  }

  function openDuplicate(idx: number) {
    if (!cfg) return
    const src = cfg.hosts[idx]
    const dup = cloneHost(src)
    if (dup.patterns.length > 0) {
      dup.patterns = [dup.patterns[0] + '-copy', ...dup.patterns.slice(1)]
    }
    setHostForm({
      open: true,
      initial: dup,
      isNew: true,
      index: -1,
      title: 'Duplicate host',
    })
  }

  async function handleSaveHost(host: HostDTO, isNew: boolean, index: number): Promise<boolean> {
    if (!cfg) return false
    const next: WorkspaceConfigDTO = {
      ...cfg,
      hosts: [...cfg.hosts],
      convertValues: cfg.convertValues,
    } as WorkspaceConfigDTO
    if (isNew) {
      next.hosts.push(host)
    } else if (index >= 0) {
      next.hosts[index] = host
    }
    const saved = await requestPersist(next)
    if (saved) {
      toast.success(isNew ? 'Host added' : 'Host updated')
    }
    return saved
  }

  async function deleteHost(idx: number) {
    if (!cfg) return
    const next: WorkspaceConfigDTO = {
      ...cfg,
      hosts: cfg.hosts.filter((_, i) => i !== idx),
      convertValues: cfg.convertValues,
    } as WorkspaceConfigDTO
    const saved = await requestPersist(next)
    if (saved) {
      toast.success('Host deleted')
    }
    setPendingDeleteHost(null)
  }

  async function deleteWorkspace() {
    try {
      await App.DeleteWorkspace(name)
      toast.success(`Workspace '${name}' deleted`)
      await refreshWs()
      showWelcome()
    } catch (e) {
      toast.error('Could not delete workspace', { description: formatError(e) })
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">{name}</h1>
          {ws?.isDefault ? (
            <Badge variant="secondary">default</Badge>
          ) : (
            <Badge variant="outline" className="font-mono text-[11px]">
              pattern: {name}.&lt;suffix&gt;
            </Badge>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => ws && App.OpenPath(ws.dir)}>
              <FolderOpen className="mr-2 h-3.5 w-3.5" /> Open workspace folder
            </DropdownMenuItem>
            <DropdownMenuItem onClick={openKeysFolder}>
              <KeyRound className="mr-2 h-3.5 w-3.5" /> Open keys folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => setDeleteWsOpen(true)}
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete workspace…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <Tabs defaultValue="hosts" className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <TabsList className="mx-6 mt-3 self-start">
          <TabsTrigger value="hosts">Hosts</TabsTrigger>
          <TabsTrigger value="keys">SSH Keys</TabsTrigger>
        </TabsList>

        <TabsContent value="hosts" className="flex min-h-0 flex-1 flex-col overflow-hidden p-6 pt-3 data-[state=inactive]:hidden">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Button onClick={openAdd}>
              <Plus className="mr-2 h-4 w-4" /> Add host
            </Button>
            <Button variant="outline" onClick={openKeygen}>
              <KeyRound className="mr-2 h-4 w-4" /> Generate key
            </Button>
            <Button variant="outline" onClick={openKeysFolder} disabled={!ws}>
              <FolderOpen className="mr-2 h-4 w-4" /> Open keys folder
            </Button>
            <div className="flex-1" />
            <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>
              <RefreshCw className="mr-2 h-3.5 w-3.5" /> Reload
            </Button>
          </div>

          <div className="flex min-h-0 flex-1 overflow-hidden rounded-md border [&>div]:h-full [&>div]:max-h-full">
            <Table>
              <TableHeader className="sticky top-0 bg-background">
                <TableRow>
                  <TableHead className="w-[28%]">Host</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead className="w-[24%]">Identity</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(cfg?.hosts?.length ?? 0) === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                      No hosts yet. Click <span className="font-medium">Add host</span> to create one.
                    </TableCell>
                  </TableRow>
                )}
                {cfg?.hosts?.map((h, i) => (
                  <HostRow
                    key={`${i}-${displayName(h)}`}
                    host={h}
                    profiles={terminalProfiles}
                    onEdit={() => openEdit(i)}
                    onDuplicate={() => openDuplicate(i)}
                    onDelete={() => setPendingDeleteHost(i)}
                    onOpenInTerminal={(profileId) => openHostInTerminal(h, profileId)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-3 text-xs text-muted-foreground">
            {cfg ? `${cfg.hosts?.length ?? 0} host(s)` : 'Loading…'}
          </div>
        </TabsContent>

        <TabsContent value="keys" className="flex min-h-0 flex-1 overflow-hidden p-6 pt-3 data-[state=inactive]:hidden">
          <KeysTab
            workspace={name}
            reloadKey={keysReloadKey}
            onAfterChange={() => setKeysReloadKey((k) => k + 1)}
            onGenerateClick={openKeygen}
          />
        </TabsContent>
      </Tabs>

      <HostFormDialog
        open={hostForm.open}
        title={hostForm.title}
        workspace={name}
        isDefault={!!ws?.isDefault}
        isNew={hostForm.isNew}
        initial={hostForm.initial}
        keysDir={ws?.keysDir ?? ''}
        onCancel={() => setHostForm((s) => ({ ...s, open: false }))}
        onSubmit={async (h) => {
          const ok = await handleSaveHost(h, hostForm.isNew, hostForm.index)
          if (ok) setHostForm((s) => ({ ...s, open: false }))
        }}
      />

      <WorkspaceKeygenDialog
        open={keygenOpen}
        onOpenChange={setKeygenOpen}
        workspace={name}
        onGenerated={() => setKeysReloadKey((k) => k + 1)}
      />

      <AlertDialog
        open={pendingDeleteHost !== null}
        onOpenChange={(v) => !v && setPendingDeleteHost(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete host?</AlertDialogTitle>
            <AlertDialogDescription>
              Removes <code>{pendingDeleteHost !== null && cfg ? displayName(cfg.hosts[pendingDeleteHost]) : ''}</code>{' '}
              from this workspace's config file.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => pendingDeleteHost !== null && deleteHost(pendingDeleteHost)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingSave !== null}
        onOpenChange={(v) => !v && cancelPendingSave()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Include directive in workspace config?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  This save adds an{' '}
                  <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
                    Include
                  </code>{' '}
                  directive to a workspace file. Workspace files are themselves
                  loaded by{' '}
                  <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
                    ~/.ssh/config
                  </code>
                  's Include line, so a nested Include can trigger OpenSSH's
                  recursive-include error.
                </p>
                <p>
                  Please review your configuration. Continue only if you are
                  sure the Include here will not loop back into this workspace.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={cancelPendingSave}>
              Review configuration
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmPendingSave}>
              Save anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteWsOpen} onOpenChange={setDeleteWsOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete workspace '{name}'?</AlertDialogTitle>
            <AlertDialogDescription>
              {ws?.isDefault
                ? 'This is the default workspace containing your imported ~/.ssh configs. Deleting it removes all hosts and keys it owns.'
                : 'Removes the workspace folder, including its config file and all keys inside it. This cannot be undone.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={deleteWorkspace}
            >
              Delete workspace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

interface HostRowProps {
  host: HostDTO
  profiles: import('@/lib/api').TerminalProfile[]
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
  onOpenInTerminal: (profileId?: string) => void
}
function HostRow({
  host,
  profiles,
  onEdit,
  onDuplicate,
  onDelete,
  onOpenInTerminal,
}: HostRowProps) {
  const canSSH = (host.patterns?.length ?? 0) > 0
  return (
    <TableRow className="cursor-pointer" onClick={onEdit}>
      <TableCell className="font-medium">{displayName(host)}</TableCell>
      <TableCell className="text-muted-foreground">{targetSummary(host)}</TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">
        {identityShort(host)}
      </TableCell>
      <TableCell onClick={(e) => e.stopPropagation()} className="text-right">
        <div className="flex items-center justify-end gap-1">
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              'h-8 w-8 text-emerald-600 hover:bg-emerald-500/15 hover:text-emerald-500',
              'dark:text-emerald-400 dark:hover:bg-emerald-400/10 dark:hover:text-emerald-300',
              'disabled:text-muted-foreground disabled:hover:bg-transparent',
            )}
            disabled={!canSSH}
            title={canSSH ? 'Open in default terminal' : 'Match-only entries cannot be opened'}
            onClick={() => onOpenInTerminal()}
          >
            <TerminalSquare className="h-3.5 w-3.5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canSSH && (
                <>
                  <DropdownMenuItem onClick={() => onOpenInTerminal()}>
                    <TerminalSquare className="mr-2 h-3.5 w-3.5" /> Open in default terminal
                  </DropdownMenuItem>
                  {profiles.length > 0 && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <TerminalSquare className="mr-2 h-3.5 w-3.5" /> Open with profile
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        <DropdownMenuLabel>Profile</DropdownMenuLabel>
                        {profiles
                          .filter((p) => !p.hidden)
                          .map((p) => (
                            <DropdownMenuItem
                              key={p.id}
                              onClick={() => onOpenInTerminal(p.id)}
                            >
                              <span className="mr-2 text-base leading-none">
                                {p.icon || '🖥️'}
                              </span>
                              {p.name}
                              {p.isDefault && (
                                <span className="ml-1 text-[10px] text-muted-foreground">
                                  (default)
                                </span>
                              )}
                            </DropdownMenuItem>
                          ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  )}
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={onEdit}>
                <Pencil className="mr-2 h-3.5 w-3.5" /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="mr-2 h-3.5 w-3.5" /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={onDelete}>
                <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  )
}

function displayName(h: HostDTO): string {
  if (h.match) return `Match ${h.match}`
  return h.patterns?.[0] ?? '(unnamed)'
}

function getOpt(h: HostDTO, key: string): string {
  const lk = key.toLowerCase()
  for (const o of h.options) {
    if (o.key.toLowerCase() === lk) return o.value
  }
  return ''
}

function targetSummary(h: HostDTO): string {
  const user = getOpt(h, 'User')
  const host = getOpt(h, 'HostName') || getOpt(h, 'Hostname')
  const port = getOpt(h, 'Port')
  let s = ''
  if (user) s += `${user}@`
  s += host || '—'
  if (port && port !== '22') s += `:${port}`
  return s
}

function identityShort(h: HostDTO): string {
  const id = getOpt(h, 'IdentityFile')
  if (!id) return ''
  const parts = id.split(/[/\\]/)
  return parts[parts.length - 1] ?? ''
}

function configHasInclude(cfg: WorkspaceConfigDTO): boolean {
  const isInclude = (key: string) => key.toLowerCase() === 'include'
  for (const g of cfg.globals ?? []) {
    if (isInclude(g.key)) return true
  }
  for (const h of cfg.hosts ?? []) {
    for (const o of h.options ?? []) {
      if (isInclude(o.key)) return true
    }
  }
  return false
}

function blankHost(): HostDTO {
  return {
    patterns: [],
    match: '',
    options: [],
    comments: [],
    convertValues: () => undefined,
  } as unknown as HostDTO
}

function cloneHost(h: HostDTO): HostDTO {
  return {
    patterns: [...(h.patterns ?? [])],
    match: h.match ?? '',
    options: (h.options ?? []).map((o) => ({ ...o })),
    comments: [...(h.comments ?? [])],
    convertValues: () => undefined,
  } as unknown as HostDTO
}
