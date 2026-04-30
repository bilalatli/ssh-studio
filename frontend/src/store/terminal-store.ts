import { create } from 'zustand'
import { App, type SessionInfo, type TerminalTheme, type SshTarget } from '@/lib/api'
import { EventsOn } from '../../wailsjs/runtime/runtime'

export interface ConnectionTab {
  id: string
  title: string
  profileName: string
  profileId: string
  workspace: string
  hostPattern: string
  isSSH: boolean
  startedAt: string
  exited: boolean
  exitCode: number
  theme: TerminalTheme | null
  ssh: SessionInfo['ssh'] | null
  fontFamily?: string
  fontSize?: number
}

interface State {
  tabs: ConnectionTab[]
  activeTabId: string | null

  hydrate: () => Promise<void>
  open: (req: { profileId?: string; sshTarget?: SshTarget; switchTo?: boolean }) => Promise<string | null>
  close: (id: string) => Promise<void>
  rename: (id: string, title: string) => Promise<void>
  setTheme: (id: string, theme: TerminalTheme | null) => Promise<void>
  setActive: (id: string | null) => void

  cycleTab: (delta: 1 | -1) => void
  closeActive: () => Promise<void>
}

const LOCAL_WORKSPACE = '(local)'

function fromSession(s: SessionInfo): ConnectionTab {
  return {
    id: s.id,
    title: s.title,
    profileName: s.profileName,
    profileId: s.profileId,
    workspace: s.ssh?.workspace || LOCAL_WORKSPACE,
    hostPattern: s.ssh?.hostPattern || '',
    isSSH: !!s.ssh && !!s.ssh.hostPattern,
    startedAt: typeof s.startedAt === 'string' ? s.startedAt : new Date().toISOString(),
    exited: !!s.exited,
    exitCode: s.exitCode ?? 0,
    theme: s.themeOverride ?? s.profile?.theme ?? null,
    ssh: s.ssh ?? null,
    fontFamily: s.profile?.fontFamily,
    fontSize: s.profile?.fontSize,
  }
}

let exitListenerInstalled = false

export const useTerminalStore = create<State>((set, get) => ({
  tabs: [],
  activeTabId: null,

  async hydrate() {
    if (!exitListenerInstalled) {
      EventsOn('terminal:exit:*', () => {})
      exitListenerInstalled = true
    }
    try {
      const list = (await App.ListTerminalSessions()) ?? []
      const tabs = list.map(fromSession)
      set({ tabs, activeTabId: tabs[0]?.id ?? null })
      tabs.forEach(installExitListener)
    } catch {
      // ignore
    }
  },

  async open({ profileId, sshTarget, switchTo = true }) {
    try {
      const session = await App.OpenTerminal({
        profileId: profileId ?? '',
        ssh: sshTarget,
      } as never)
      const tab = fromSession(session)
      installExitListener(tab)
      set((s) => ({
        tabs: [...s.tabs, tab],
        activeTabId: switchTo ? tab.id : s.activeTabId ?? tab.id,
      }))
      return tab.id
    } catch (e) {
      throw e
    }
  },

  async close(id) {
    try {
      await App.CloseTerminal(id)
    } catch {
      // ignore — may already be dead
    }
    set((s) => {
      const tabs = s.tabs.filter((t) => t.id !== id)
      let active = s.activeTabId
      if (active === id) {
        active = tabs[0]?.id ?? null
      }
      return { tabs, activeTabId: active }
    })
  },

  async rename(id, title) {
    await App.RenameTerminal(id, title)
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === id ? { ...t, title } : t)),
    }))
  },

  async setTheme(id, theme) {
    await App.SetTerminalTheme(id, theme as never)
    set((s) => ({
      tabs: s.tabs.map((t) => (t.id === id ? { ...t, theme: theme ?? null } : t)),
    }))
  },

  setActive(id) {
    set({ activeTabId: id })
  },

  cycleTab(delta) {
    const { tabs, activeTabId } = get()
    if (tabs.length === 0) return
    const idx = Math.max(
      0,
      tabs.findIndex((t) => t.id === activeTabId),
    )
    const next = (idx + delta + tabs.length) % tabs.length
    set({ activeTabId: tabs[next].id })
  },

  async closeActive() {
    const { activeTabId } = get()
    if (activeTabId) {
      await get().close(activeTabId)
    }
  },
}))

function installExitListener(tab: ConnectionTab) {
  EventsOn(`terminal:exit:${tab.id}`, (code: number) => {
    useTerminalStore.setState((s) => ({
      tabs: s.tabs.map((t) =>
        t.id === tab.id ? { ...t, exited: true, exitCode: code ?? 0 } : t,
      ),
    }))
  })
}

export function workspacesWithSessions(tabs: ConnectionTab[]): string[] {
  const seen = new Set<string>()
  for (const t of tabs) seen.add(t.workspace)
  return Array.from(seen).sort((a, b) => {
    if (a === LOCAL_WORKSPACE) return 1
    if (b === LOCAL_WORKSPACE) return -1
    return a.localeCompare(b)
  })
}

export const LOCAL_WORKSPACE_LABEL = LOCAL_WORKSPACE
