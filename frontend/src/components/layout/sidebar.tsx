import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  FolderTree,
  Plus,
  Wrench,
  Archive,
  KeyRound,
  Settings,
  Info,
  Star,
  TerminalSquare,
  ListOrdered,
  ShieldCheck,
  LayoutDashboard,
  Radio,
  Activity,
  Globe,
  Network,
  Webhook,
  Fingerprint,
  Globe2,
} from 'lucide-react'
import type { ToolKind } from '@/store/app-store'
import { cn } from '@/lib/utils'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { ThemeToggle } from '@/components/theme-toggle'
import { useAppStore } from '@/store/app-store'
import { useTerminalStore } from '@/store/terminal-store'
import { NewWorkspaceDialog } from '@/components/dialogs/new-workspace-dialog'
import { BackupDialog } from '@/components/dialogs/backup-dialog'
import { GlobalKeygenDialog } from '@/components/dialogs/global-keygen-dialog'

interface SidebarItemProps {
  icon: React.ReactNode
  label: string
  active?: boolean
  onClick?: () => void
  trailing?: React.ReactNode
  indent?: boolean
}

function SidebarItem({ icon, label, active, onClick, trailing, indent }: SidebarItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground transition-colors',
        'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
        active && 'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
        indent && 'pl-8',
      )}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground">
        {icon}
      </span>
      <span className="flex-1 truncate text-left">{label}</span>
      {trailing}
    </button>
  )
}

export function Sidebar() {
  const view = useAppStore((s) => s.view)
  const workspaces = useAppStore((s) => s.workspaces)
  const selectWorkspace = useAppStore((s) => s.selectWorkspace)
  const showSettings = useAppStore((s) => s.showSettings)
  const showAbout = useAppStore((s) => s.showAbout)
  const showConnections = useAppStore((s) => s.showConnections)
  const showTerminalProfiles = useAppStore((s) => s.showTerminalProfiles)
  const showKnownHosts = useAppStore((s) => s.showKnownHosts)
  const showDashboard = useAppStore((s) => s.showDashboard)
  const showTool = useAppStore((s) => s.showTool)

  const activeTool = view.kind === 'tools' ? view.tool : null

  const activeSessionCount = useTerminalStore((s) => s.tabs.length)

  const [wsOpen, setWsOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(true)

  const [newWsOpen, setNewWsOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  const [keygenOpen, setKeygenOpen] = useState(false)

  const activeName = view.kind === 'workspace' ? view.name : null

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <KeyRound className="h-4 w-4" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold">SSH Studio</span>
          <span className="text-[11px] text-muted-foreground">Config & keys</span>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <nav className="flex flex-col gap-1 p-2">
          <SidebarItem
            icon={<LayoutDashboard className="h-4 w-4" />}
            label="Dashboard"
            active={view.kind === 'dashboard'}
            onClick={showDashboard}
          />

          <Separator className="my-2 bg-sidebar-border" />

          <Collapsible open={wsOpen} onOpenChange={setWsOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-sidebar-accent"
              >
                {wsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <FolderTree className="h-3.5 w-3.5" />
                <span className="flex-1 text-left">Workspaces</span>
                <span className="rounded bg-sidebar-accent px-1.5 text-[10px] font-medium text-sidebar-accent-foreground">
                  {workspaces.length}
                </span>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="flex flex-col">
                {workspaces.length === 0 && (
                  <div className="px-8 py-2 text-xs text-muted-foreground">
                    No workspaces yet.
                  </div>
                )}
                {/* Cap the workspace list at 40% of viewport height with its
                    own scroll so a long list doesn't push the rest of the
                    sidebar off-screen. */}
                <div className="max-h-[40vh] overflow-y-auto pr-1">
                  {workspaces.map((w) => (
                    <SidebarItem
                      key={w.name}
                      icon={
                        w.isDefault ? (
                          <Star className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                        )
                      }
                      label={w.name}
                      active={activeName === w.name}
                      onClick={() => selectWorkspace(w.name)}
                      indent
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setNewWsOpen(true)}
                  className="mt-1 flex items-center gap-2 rounded-md px-8 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New workspace
                </button>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <Separator className="my-2 bg-sidebar-border" />

          <SidebarItem
            icon={<TerminalSquare className="h-4 w-4" />}
            label="Connections"
            active={view.kind === 'connections'}
            onClick={showConnections}
            trailing={
              activeSessionCount > 0 ? (
                <span className="rounded bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                  {activeSessionCount}
                </span>
              ) : undefined
            }
          />
          <SidebarItem
            icon={<ListOrdered className="h-4 w-4" />}
            label="Terminal profiles"
            active={view.kind === 'terminal-profiles'}
            onClick={showTerminalProfiles}
          />
          <SidebarItem
            icon={<ShieldCheck className="h-4 w-4" />}
            label="Known hosts"
            active={view.kind === 'known-hosts'}
            onClick={showKnownHosts}
          />

          <Separator className="my-2 bg-sidebar-border" />

          <Collapsible open={toolsOpen} onOpenChange={setToolsOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-sidebar-accent"
              >
                {toolsOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <Wrench className="h-3.5 w-3.5" />
                <span className="flex-1 text-left">Tools</span>
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="flex flex-col">
                <SidebarItem
                  icon={<Archive className="h-3.5 w-3.5" />}
                  label="Backup & Restore"
                  onClick={() => setBackupOpen(true)}
                  indent
                />
                <SidebarItem
                  icon={<KeyRound className="h-3.5 w-3.5" />}
                  label="Generate Key"
                  onClick={() => setKeygenOpen(true)}
                  indent
                />
                <ToolItem icon={<Radio className="h-3.5 w-3.5" />} label="Port Listener" tool="port-listener" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Activity className="h-3.5 w-3.5" />} label="TCP Probe" tool="tcp-probe" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Globe className="h-3.5 w-3.5" />} label="cURL Tester" tool="curl-tester" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Network className="h-3.5 w-3.5" />} label="Local Listening Ports" tool="local-ports" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Webhook className="h-3.5 w-3.5" />} label="WebSocket Tester" tool="websocket-tester" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Fingerprint className="h-3.5 w-3.5" />} label="Key Fingerprint" tool="key-fingerprint" active={activeTool} onSelect={showTool} />
                <ToolItem icon={<Globe2 className="h-3.5 w-3.5" />} label="DNS Lookup" tool="dns-lookup" active={activeTool} onSelect={showTool} />
              </div>
            </CollapsibleContent>
          </Collapsible>

          <Separator className="my-2 bg-sidebar-border" />

          <SidebarItem
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            active={view.kind === 'settings'}
            onClick={showSettings}
          />
          <SidebarItem
            icon={<Info className="h-4 w-4" />}
            label="About"
            active={view.kind === 'about'}
            onClick={showAbout}
          />
        </nav>
      </ScrollArea>

      <div className="flex items-center justify-between border-t border-sidebar-border p-2">
        <span className="px-2 text-[11px] text-muted-foreground">v0.2.0</span>
        <ThemeToggle />
      </div>

      <NewWorkspaceDialog open={newWsOpen} onOpenChange={setNewWsOpen} />
      <BackupDialog open={backupOpen} onOpenChange={setBackupOpen} />
      <GlobalKeygenDialog open={keygenOpen} onOpenChange={setKeygenOpen} />
    </aside>
  )
}

interface ToolItemProps {
  icon: React.ReactNode
  label: string
  tool: ToolKind
  active: ToolKind | null
  onSelect: (t: ToolKind) => void
}
function ToolItem({ icon, label, tool, active, onSelect }: ToolItemProps) {
  return (
    <SidebarItem
      icon={icon}
      label={label}
      active={active === tool}
      onClick={() => onSelect(tool)}
      indent
    />
  )
}
