import { create } from 'zustand'
import { App, type WorkspaceInfo } from '@/lib/api'

export type SidebarView =
  | { kind: 'welcome' }
  | { kind: 'dashboard' }
  | { kind: 'workspace'; name: string }
  | { kind: 'connections' }
  | { kind: 'terminal-profiles' }
  | { kind: 'known-hosts' }
  | { kind: 'tools'; tool: ToolKind }
  | { kind: 'settings' }
  | { kind: 'about' }

export type ToolKind =
  | 'port-listener'
  | 'tcp-probe'
  | 'curl-tester'
  | 'local-ports'
  | 'websocket-tester'
  | 'key-fingerprint'
  | 'dns-lookup'

interface AppState {
  workspaces: WorkspaceInfo[]
  view: SidebarView
  loading: boolean

  refreshWorkspaces: () => Promise<void>
  selectWorkspace: (name: string) => void
  showWelcome: () => void
  showDashboard: () => void
  showSettings: () => void
  showAbout: () => void
  showConnections: () => void
  showTerminalProfiles: () => void
  showKnownHosts: () => void
  showTool: (tool: ToolKind) => void
}

export const useAppStore = create<AppState>((set, get) => ({
  workspaces: [],
  view: { kind: 'dashboard' },
  loading: false,

  async refreshWorkspaces() {
    set({ loading: true })
    try {
      const list = (await App.ListWorkspaces()) ?? []
      set({ workspaces: list })
      const v = get().view
      if (v.kind === 'workspace' && !list.some((w) => w.name === v.name)) {
        set({ view: { kind: 'welcome' } })
      }
    } finally {
      set({ loading: false })
    }
  },

  selectWorkspace(name) {
    set({ view: { kind: 'workspace', name } })
  },
  showWelcome() {
    set({ view: { kind: 'welcome' } })
  },
  showSettings() {
    set({ view: { kind: 'settings' } })
  },
  showAbout() {
    set({ view: { kind: 'about' } })
  },
  showConnections() {
    set({ view: { kind: 'connections' } })
  },
  showTerminalProfiles() {
    set({ view: { kind: 'terminal-profiles' } })
  },
  showKnownHosts() {
    set({ view: { kind: 'known-hosts' } })
  },
  showDashboard() {
    set({ view: { kind: 'dashboard' } })
  },
  showTool(tool) {
    set({ view: { kind: 'tools', tool } })
  },
}))
