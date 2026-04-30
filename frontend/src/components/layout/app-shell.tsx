import { useEffect } from 'react'
import { useAppStore } from '@/store/app-store'
import { useTerminalStore } from '@/store/terminal-store'
import { Sidebar } from '@/components/layout/sidebar'
import { WelcomeView } from '@/components/views/welcome-view'
import { WorkspaceView } from '@/components/views/workspace-view'
import { SettingsView } from '@/components/views/settings-view'
import { AboutView } from '@/components/views/about-view'
import { ConnectionsView } from '@/components/views/connections-view'
import { TerminalProfilesView } from '@/components/views/terminal-profiles-view'
import { KnownHostsView } from '@/components/views/known-hosts-view'
import { DashboardView } from '@/components/views/dashboard-view'
import { PortListenerView } from '@/components/views/tools/port-listener-view'
import { TcpProbeView } from '@/components/views/tools/tcp-probe-view'
import { CurlTesterView } from '@/components/views/tools/curl-tester-view'
import { LocalPortsView } from '@/components/views/tools/local-ports-view'
import { WebSocketView } from '@/components/views/tools/websocket-view'
import { KeyFingerprintView } from '@/components/views/tools/key-fingerprint-view'
import { DnsLookupView } from '@/components/views/tools/dns-lookup-view'
import { useWindowPersist } from '@/hooks/use-window-persist'
import { useTerminalShortcuts } from '@/hooks/use-terminal-shortcuts'
import { cn } from '@/lib/utils'

export function AppShell() {
  const view = useAppStore((s) => s.view)
  const refresh = useAppStore((s) => s.refreshWorkspaces)
  const hydrateTerminals = useTerminalStore((s) => s.hydrate)

  useEffect(() => {
    refresh()
    hydrateTerminals()
  }, [refresh, hydrateTerminals])

  useWindowPersist()
  useTerminalShortcuts()

  const showingConnections = view.kind === 'connections'
  return (
    <div className="flex h-full w-full overflow-hidden">
      <Sidebar />
      <main className="relative flex-1 overflow-hidden bg-background">
        {/* Connections is permanently mounted with a positive layout size so
            xterm.js can keep its DOM/canvas state. We hide it via
            visibility/pointer-events instead of display:none — display:none
            collapses the element to 0×0 and xterm wipes its render on the
            next fit(). */}
        <div
          className={cn(
            'absolute inset-0 z-10',
            showingConnections ? '' : 'pointer-events-none invisible',
          )}
          aria-hidden={!showingConnections}
        >
          <ConnectionsView />
        </div>
        {!showingConnections && (
          <>
            {view.kind === 'welcome' && <WelcomeView />}
            {view.kind === 'dashboard' && <DashboardView />}
            {view.kind === 'workspace' && (
              <WorkspaceView name={view.name} key={view.name} />
            )}
            {view.kind === 'terminal-profiles' && <TerminalProfilesView />}
            {view.kind === 'known-hosts' && <KnownHostsView />}
            {view.kind === 'tools' && view.tool === 'port-listener' && <PortListenerView />}
            {view.kind === 'tools' && view.tool === 'tcp-probe' && <TcpProbeView />}
            {view.kind === 'tools' && view.tool === 'curl-tester' && <CurlTesterView />}
            {view.kind === 'tools' && view.tool === 'local-ports' && <LocalPortsView />}
            {view.kind === 'tools' && view.tool === 'websocket-tester' && <WebSocketView />}
            {view.kind === 'tools' && view.tool === 'key-fingerprint' && <KeyFingerprintView />}
            {view.kind === 'tools' && view.tool === 'dns-lookup' && <DnsLookupView />}
            {view.kind === 'settings' && <SettingsView />}
            {view.kind === 'about' && <AboutView />}
          </>
        )}
      </main>
    </div>
  )
}
