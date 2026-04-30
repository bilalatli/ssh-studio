import { create } from 'zustand'
import { App, type TerminalProfile, type TerminalTheme } from '@/lib/api'

interface State {
  profiles: TerminalProfile[]
  presets: TerminalTheme[]
  loading: boolean

  refresh: () => Promise<void>
  refreshPresets: () => Promise<void>
  save: (p: TerminalProfile) => Promise<TerminalProfile | null>
  remove: (id: string) => Promise<void>
  setDefault: (id: string) => Promise<void>
  detectAndAdd: () => Promise<number>
}

export const useProfileStore = create<State>((set, get) => ({
  profiles: [],
  presets: [],
  loading: false,

  async refresh() {
    set({ loading: true })
    try {
      const list = await App.ListTerminalProfiles()
      set({ profiles: list ?? [] })
    } finally {
      set({ loading: false })
    }
  },
  async refreshPresets() {
    if (get().presets.length > 0) return
    try {
      const list = await App.PresetTerminalThemes()
      set({ presets: list ?? [] })
    } catch {
      // ignore
    }
  },
  async save(p) {
    const saved = await App.SaveTerminalProfile(p as never)
    await get().refresh()
    return saved ?? null
  },
  async remove(id) {
    await App.DeleteTerminalProfile(id)
    await get().refresh()
  },
  async setDefault(id) {
    await App.SetDefaultTerminalProfile(id)
    await get().refresh()
  },
  async detectAndAdd() {
    const detected = await App.DetectAvailableShells()
    const existing = get().profiles
    const haveByPath = new Set(
      existing.map((p) => commandLinePath(p.commandLine).toLowerCase()),
    )
    let added = 0
    for (const d of detected ?? []) {
      const path = d.Path?.toLowerCase() ?? ''
      if (!path || haveByPath.has(path)) continue
      const cmd = needsQuotes(d.Path) ? `"${d.Path}"${d.DefaultArgs}` : `${d.Path}${d.DefaultArgs}`
      await App.SaveTerminalProfile({
        id: '',
        name: d.Name,
        commandLine: cmd,
        shellType: d.ShellType,
        icon: d.Icon ?? '',
        tabTitle: '',
        runAsAdmin: false,
        hidden: false,
        isDefault: false,
        theme: { name: 'Default Dark' } as TerminalTheme,
        fontFamily: 'Cascadia Mono, Consolas, Menlo, monospace',
        fontSize: 13,
        env: {},
        createdAt: new Date().toISOString() as never,
        updatedAt: new Date().toISOString() as never,
        startingDirectory: '',
      } as never)
      added++
    }
    if (added > 0) await get().refresh()
    return added
  },
}))

function commandLinePath(line: string): string {
  if (line.startsWith('"')) {
    const end = line.indexOf('"', 1)
    if (end > 0) return line.slice(1, end)
  }
  const sp = line.indexOf(' ')
  return sp > 0 ? line.slice(0, sp) : line
}

function needsQuotes(p: string | undefined): boolean {
  return !!p && p.includes(' ')
}
