import { useEffect, useState } from 'react'
import { Settings, FolderOpen, RefreshCw } from 'lucide-react'
import { App, type AppConfigDTO } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'

export function SettingsView() {
  const [cfg, setCfg] = useState<AppConfigDTO | null>(null)
  const [loading, setLoading] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const c = await App.GetAppConfig()
      setCfg(c)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <Settings className="h-5 w-5" /> Settings
        </h1>
        <Button variant="ghost" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />
          Reload
        </Button>
      </header>
      <div className="flex-1 overflow-auto p-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <Section title="Paths" hint="These are managed by the app and shown for reference.">
            <ReadonlyPath
              label="App config file"
              value={cfg?.configFile ?? ''}
              onReveal={(p) => App.OpenPath(directoryOf(p))}
            />
            <ReadonlyPath
              label="Workspaces directory"
              value={cfg?.configDir ?? ''}
              onReveal={(p) => App.OpenPath(p)}
            />
            <ReadonlyPath
              label="SSH directory"
              value={cfg?.sshDir ?? ''}
              onReveal={(p) => App.OpenPath(p)}
            />
          </Section>

          <Section
            title="Window"
            hint="Window size is saved automatically when you resize the app."
          >
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
              Last saved: {cfg ? `${cfg.windowWidth} × ${cfg.windowHeight}` : '—'}
            </div>
          </Section>
        </div>
      </div>
    </div>
  )
}

interface SectionProps {
  title: string
  hint?: string
  children: React.ReactNode
}
function Section({ title, hint, children }: SectionProps) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

interface ReadonlyPathProps {
  label: string
  value: string
  onReveal: (p: string) => void
}
function ReadonlyPath({ label, value, onReveal }: ReadonlyPathProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        <code className="flex-1 truncate rounded-md border bg-muted/40 px-3 py-2 text-xs">
          {value || '—'}
        </code>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => value && onReveal(value)}
          disabled={!value}
        >
          <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
          Reveal
        </Button>
      </div>
    </div>
  )
}

function directoryOf(p: string): string {
  const idx = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'))
  return idx > 0 ? p.slice(0, idx) : p
}
