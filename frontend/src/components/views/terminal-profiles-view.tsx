import { useEffect, useMemo, useState } from 'react'
import { Plus, Star, Trash2, Wand2, Save, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useProfileStore } from '@/store/profile-store'
import { type TerminalProfile, type TerminalTheme } from '@/lib/api'
import { formatError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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

const SHELL_TYPES = ['bash', 'sh', 'zsh', 'powershell', 'pwsh', 'cmd', 'wsl', 'custom'] as const

function blankProfile(): TerminalProfile {
  return {
    id: '',
    name: '',
    commandLine: '',
    startingDirectory: '',
    icon: '',
    tabTitle: '',
    runAsAdmin: false,
    hidden: false,
    isDefault: false,
    shellType: 'custom',
    theme: { name: 'Default Dark' } as TerminalTheme,
    fontFamily: 'Cascadia Mono, Consolas, Menlo, monospace',
    fontSize: 13,
    env: {},
  } as unknown as TerminalProfile
}

export function TerminalProfilesView() {
  const profiles = useProfileStore((s) => s.profiles)
  const presets = useProfileStore((s) => s.presets)
  const refresh = useProfileStore((s) => s.refresh)
  const refreshPresets = useProfileStore((s) => s.refreshPresets)
  const save = useProfileStore((s) => s.save)
  const remove = useProfileStore((s) => s.remove)
  const setDefault = useProfileStore((s) => s.setDefault)
  const detect = useProfileStore((s) => s.detectAndAdd)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<TerminalProfile | null>(null)
  const [pendingDelete, setPendingDelete] = useState<TerminalProfile | null>(null)

  function patch(p: Partial<TerminalProfile>) {
    setDraft((prev) => (prev ? ({ ...prev, ...p } as TerminalProfile) : prev))
  }

  useEffect(() => {
    refresh()
    refreshPresets()
  }, [refresh, refreshPresets])

  useEffect(() => {
    if (!selectedId && profiles.length > 0) {
      setSelectedId(profiles[0].id)
    }
  }, [selectedId, profiles])

  const selected = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? null,
    [profiles, selectedId],
  )

  useEffect(() => {
    setDraft(selected ? clone(selected) : null)
  }, [selected])

  function startNew() {
    const blank = blankProfile()
    setSelectedId(null)
    setDraft(blank)
  }

  async function commit() {
    if (!draft) return
    if (!draft.name.trim()) {
      toast.error('Name is required')
      return
    }
    if (!draft.commandLine.trim()) {
      toast.error('Command line is required')
      return
    }
    try {
      const saved = await save(draft)
      if (saved) setSelectedId(saved.id)
      toast.success('Profile saved')
    } catch (e) {
      toast.error('Save failed', { description: formatError(e) })
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      await remove(pendingDelete.id)
      toast.success(`Deleted '${pendingDelete.name}'`)
      setPendingDelete(null)
      if (selectedId === pendingDelete.id) {
        setSelectedId(null)
        setDraft(null)
      }
    } catch (e) {
      toast.error('Delete failed', { description: formatError(e) })
    }
  }

  async function runDetect() {
    try {
      const added = await detect()
      if (added === 0) toast.info('No new shells found')
      else toast.success(`Added ${added} profile${added === 1 ? '' : 's'}`)
    } catch (e) {
      toast.error('Auto-detect failed', { description: formatError(e) })
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <h1 className="text-lg font-semibold">Terminal profiles</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={runDetect}>
            <Search className="mr-2 h-3.5 w-3.5" /> Auto-detect shells
          </Button>
          <Button size="sm" onClick={startNew}>
            <Plus className="mr-2 h-3.5 w-3.5" /> New profile
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-4 p-6">
        <aside className="w-72 shrink-0 rounded-md border">
          <ul className="max-h-full overflow-auto">
            {profiles.length === 0 && (
              <li className="p-4 text-center text-xs text-muted-foreground">
                No profiles yet. Use Auto-detect or create one.
              </li>
            )}
            {profiles.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={cn(
                    'flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm hover:bg-accent',
                    selectedId === p.id && 'bg-accent font-medium',
                  )}
                >
                  <span className="text-base leading-none">{p.icon || '🖥️'}</span>
                  <span className="flex-1 truncate">{p.name}</span>
                  {p.isDefault && (
                    <span title="Default profile">
                      <Star className="h-3.5 w-3.5 fill-current text-yellow-400" />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="flex min-h-0 flex-1 flex-col rounded-md border">
          {!draft ? (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
              Select a profile or create a new one.
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b px-4 py-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <span className="text-base leading-none">{draft.icon || '🖥️'}</span>
                  {draft.name || 'New profile'}
                  {draft.isDefault && (
                    <Star className="h-3.5 w-3.5 fill-current text-yellow-400" />
                  )}
                </h2>
                <div className="flex gap-2">
                  {selected && !selected.isDefault && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => selected && setDefault(selected.id)}
                    >
                      <Star className="mr-1.5 h-3.5 w-3.5" /> Set default
                    </Button>
                  )}
                  {selected && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setPendingDelete(selected)}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                    </Button>
                  )}
                  <Button size="sm" onClick={commit}>
                    <Save className="mr-1.5 h-3.5 w-3.5" /> Save
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Name" hint="Shown in the profile dropdown.">
                    <Input
                      value={draft.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </Field>
                  <Field label="Icon" hint="Emoji or path to image.">
                    <Input
                      value={draft.icon ?? ''}
                      onChange={(e) => patch({ icon: e.target.value })}
                    />
                  </Field>
                  <Field
                    label="Command line"
                    hint='Quote paths with spaces, e.g. "C:\Program Files\Git\bin\bash.exe" --login -i'
                  >
                    <Input
                      value={draft.commandLine}
                      onChange={(e) => patch({ commandLine: e.target.value })}
                    />
                  </Field>
                  <Field label="Shell type" hint="Drives the SSH launch template.">
                    <Select
                      value={draft.shellType}
                      onValueChange={(v) =>
                        patch({ shellType: v as TerminalProfile['shellType'] })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SHELL_TYPES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Starting directory" hint="Empty = user home. Env vars expanded.">
                    <Input
                      value={draft.startingDirectory ?? ''}
                      onChange={(e) =>
                        patch({ startingDirectory: e.target.value })
                      }
                      placeholder="%USERPROFILE% or $HOME"
                    />
                  </Field>
                  <Field label="Tab title" hint="Empty = profile name.">
                    <Input
                      value={draft.tabTitle ?? ''}
                      onChange={(e) => patch({ tabTitle: e.target.value })}
                    />
                  </Field>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-3">
                  <ToggleField
                    label="Run as Administrator"
                    hint="Requested at spawn (UAC prompt on Windows)."
                    value={!!draft.runAsAdmin}
                    onChange={(v) => patch({ runAsAdmin: v })}
                  />
                  <ToggleField
                    label="Hide from quick list"
                    hint="Hidden profiles still work via Connections + manual selection."
                    value={!!draft.hidden}
                    onChange={(v) => patch({ hidden: v })}
                  />
                </div>

                <Separator />

                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Appearance
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Theme">
                    <Select
                      value={draft.theme?.name ?? ''}
                      onValueChange={(name) => {
                        const preset = presets.find((p) => p.name === name)
                        if (preset) patch({ theme: preset })
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pick a preset" />
                      </SelectTrigger>
                      <SelectContent>
                        {presets.map((p) => (
                          <SelectItem key={p.name} value={p.name ?? 'Custom'}>
                            <span className="flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-full border"
                                style={{ backgroundColor: p.background }}
                              />
                              {p.name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Font family">
                    <Input
                      value={draft.fontFamily ?? ''}
                      onChange={(e) => patch({ fontFamily: e.target.value })}
                    />
                  </Field>
                  <Field label="Font size">
                    <Input
                      type="number"
                      min={8}
                      max={32}
                      value={draft.fontSize ?? 13}
                      onChange={(e) =>
                        patch({ fontSize: parseInt(e.target.value, 10) || 13 })
                      }
                    />
                  </Field>
                </div>

                <Separator />

                <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Environment overrides
                  <Wand2 className="h-3 w-3 opacity-60" />
                </h3>
                <EnvEditor
                  env={draft.env ?? {}}
                  onChange={(next) => patch({ env: next })}
                />
              </div>
            </div>
          )}
        </section>
      </div>

      <AlertDialog open={!!pendingDelete} onOpenChange={(v) => !v && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete profile '{pendingDelete?.name}'?</AlertDialogTitle>
            <AlertDialogDescription>
              Active terminal sessions launched from this profile keep running until closed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function clone(p: TerminalProfile): TerminalProfile {
  return JSON.parse(JSON.stringify(p)) as TerminalProfile
}

interface FieldProps {
  label: string
  hint?: string
  children: React.ReactNode
}
function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

interface ToggleFieldProps {
  label: string
  hint?: string
  value: boolean
  onChange: (v: boolean) => void
}
function ToggleField({ label, hint, value, onChange }: ToggleFieldProps) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md border p-3">
      <div className="space-y-1">
        <Label className="text-xs">{label}</Label>
        {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  )
}

interface EnvEditorProps {
  env: Record<string, string>
  onChange: (next: Record<string, string>) => void
}
function EnvEditor({ env, onChange }: EnvEditorProps) {
  const entries = Object.entries(env)
  function update(idx: number, key: string, value: string) {
    const next: Record<string, string> = {}
    entries.forEach(([k, v], i) => {
      if (i === idx) {
        if (key.trim()) next[key] = value
      } else {
        next[k] = v
      }
    })
    onChange(next)
  }
  function addRow() {
    onChange({ ...env, '': '' })
  }
  function remove(idx: number) {
    const next: Record<string, string> = {}
    entries.forEach(([k, v], i) => {
      if (i !== idx) next[k] = v
    })
    onChange(next)
  }
  return (
    <div className="space-y-2">
      {entries.length === 0 && (
        <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
          No overrides. The shell inherits the app's environment.
        </p>
      )}
      {entries.map(([k, v], i) => (
        <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
          <Input
            placeholder="VAR"
            value={k}
            onChange={(e) => update(i, e.target.value, v)}
          />
          <Input
            placeholder="value"
            value={v}
            onChange={(e) => update(i, k, e.target.value)}
          />
          <Button variant="ghost" size="icon" onClick={() => remove(i)}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={addRow}>
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Add row
      </Button>
    </div>
  )
}
