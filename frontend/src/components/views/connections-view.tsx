import { useEffect, useMemo, useState } from 'react'
import { Plug, TerminalSquare } from 'lucide-react'
import {
  useTerminalStore,
  workspacesWithSessions,
  LOCAL_WORKSPACE_LABEL,
  type ConnectionTab,
} from '@/store/terminal-store'
import { SessionTab } from '@/components/terminal/session-tab'
import { TerminalInstance } from '@/components/terminal/terminal-instance'
import { SshInfoDialog } from '@/components/terminal/ssh-info-dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function ConnectionsView() {
  const tabs = useTerminalStore((s) => s.tabs)
  const activeId = useTerminalStore((s) => s.activeTabId)
  const setActive = useTerminalStore((s) => s.setActive)

  const workspaces = useMemo(() => workspacesWithSessions(tabs), [tabs])
  const activeTab = useMemo(() => tabs.find((t) => t.id === activeId) ?? null, [tabs, activeId])
  const selectedWs = activeTab?.workspace ?? workspaces[0] ?? null
  const sessionsInWs = useMemo(
    () => (selectedWs ? tabs.filter((t) => t.workspace === selectedWs) : []),
    [tabs, selectedWs],
  )

  const [infoTab, setInfoTab] = useState<ConnectionTab | null>(null)

  function selectWorkspace(ws: string) {
    if (ws === selectedWs) return
    const first = tabs.find((t) => t.workspace === ws)
    if (first) setActive(first.id)
  }

  useEffect(() => {
    if (sessionsInWs.length > 0 && !sessionsInWs.some((t) => t.id === activeId)) {
      setActive(sessionsInWs[0].id)
    }
  }, [sessionsInWs, activeId, setActive])

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <TerminalSquare className="h-5 w-5" /> Connections
        </h1>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {tabs.length === 0 ? (
            <span>No active sessions</span>
          ) : (
            <span>
              {tabs.length} session{tabs.length === 1 ? '' : 's'} across {workspaces.length}{' '}
              workspace{workspaces.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </header>

      {tabs.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-6">
          <Tabs
            value={selectedWs ?? ''}
            onValueChange={selectWorkspace}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TabsList className="self-start">
              {workspaces.map((ws) => {
                const count = tabs.filter((t) => t.workspace === ws).length
                return (
                  <TabsTrigger key={ws} value={ws}>
                    <span className="mr-2">
                      {ws === LOCAL_WORKSPACE_LABEL ? 'Local' : ws}
                    </span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                      {count}
                    </Badge>
                  </TabsTrigger>
                )
              })}
            </TabsList>

            <div className="mt-3 flex items-center gap-1 overflow-x-auto rounded-md border bg-card p-1">
              {sessionsInWs.map((t) => (
                <SessionTab
                  key={t.id}
                  tab={t}
                  active={t.id === activeId}
                  onSelect={() => setActive(t.id)}
                  onRequestInfo={(tab) => setInfoTab(tab)}
                />
              ))}
            </div>

            <div className="relative mt-3 min-h-0 flex-1">
              {tabs.map((t) => {
                const isActive = t.id === activeId
                return (
                  <div
                    key={t.id}
                    className={cn(
                      'absolute inset-0 flex',
                      !isActive && 'pointer-events-none invisible',
                    )}
                    aria-hidden={!isActive}
                  >
                    <TerminalInstance
                      id={t.id}
                      active={isActive}
                      theme={t.theme}
                      fontFamily={t.fontFamily}
                      fontSize={t.fontSize}
                    />
                  </div>
                )
              })}
            </div>
          </Tabs>
        </div>
      )}

      <SshInfoDialog tab={infoTab} onOpenChange={(v) => !v && setInfoTab(null)} />
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="flex max-w-md flex-col items-center text-center">
        <Plug className="mb-3 h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">No active connections</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Open a host with the terminal icon, or start a fresh shell from a workspace's host
          row.
        </p>
        <div className="mt-4 flex gap-2">
          <Button asChild variant="outline" size="sm">
            <a href="#" onClick={(e) => e.preventDefault()}>
              See terminal profiles in Settings → Terminals
            </a>
          </Button>
        </div>
      </div>
    </div>
  )
}
