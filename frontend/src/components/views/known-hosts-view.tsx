import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  FolderOpen,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { App, type KnownHostsDTO } from '@/lib/api'
import { formatError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

export function KnownHostsView() {
  const [data, setData] = useState<KnownHostsDTO | null>(null)
  const [content, setContent] = useState('')
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [gotoValue, setGotoValue] = useState('')
  const [confirmReload, setConfirmReload] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  const [cursorLine, setCursorLine] = useState(1)
  const [cursorCol, setCursorCol] = useState(1)

  const editorRef = useRef<HTMLTextAreaElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const dto = await App.ReadKnownHosts()
      setData(dto)
      setContent(dto.content ?? '')
      setDirty(false)
    } catch (e) {
      toast.error('Failed to read known_hosts', { description: formatError(e) })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const lineCount = useMemo(() => {
    if (content === '') return 1
    const trailingNewline = content.endsWith('\n') ? 0 : 1
    return content.split('\n').length - 1 + trailingNewline
  }, [content])

  const gutterText = useMemo(() => {
    const total = Math.max(lineCount, 1)
    return Array.from({ length: total }, (_, i) => i + 1).join('\n')
  }, [lineCount])

  function syncScroll() {
    const ed = editorRef.current
    const gut = gutterRef.current
    if (ed && gut) gut.scrollTop = ed.scrollTop
  }

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setContent(e.target.value)
    setDirty(true)
    updateCursor(e.target)
  }

  function updateCursor(el: HTMLTextAreaElement) {
    const before = el.value.slice(0, el.selectionStart)
    const lines = before.split('\n')
    setCursorLine(lines.length)
    setCursorCol(lines[lines.length - 1].length + 1)
  }

  function gotoLine(target: number) {
    const ed = editorRef.current
    if (!ed) return
    if (!Number.isFinite(target) || target < 1) return
    const lines = content.split('\n')
    const clamped = Math.min(Math.max(1, Math.floor(target)), Math.max(lines.length, 1))
    let pos = 0
    for (let i = 0; i < clamped - 1; i++) pos += lines[i].length + 1
    const lineEnd = pos + (lines[clamped - 1]?.length ?? 0)
    ed.focus()
    ed.setSelectionRange(pos, lineEnd)
    // Scroll the selected line into view by using a temporary anchor element.
    // The simplest reliable approach: set scrollTop based on line height.
    const lineHeight = parseFloat(getComputedStyle(ed).lineHeight) || 18
    const visibleLines = Math.floor(ed.clientHeight / lineHeight)
    ed.scrollTop = Math.max(0, (clamped - Math.floor(visibleLines / 2)) * lineHeight)
    syncScroll()
    updateCursor(ed)
  }

  function onGotoSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const n = parseInt(gotoValue, 10)
    if (!Number.isFinite(n)) return
    gotoLine(n)
  }

  async function save() {
    setSaving(true)
    try {
      await App.WriteKnownHosts(content)
      const dto = await App.ReadKnownHosts()
      setData(dto)
      setContent(dto.content ?? '')
      setDirty(false)
      toast.success('known_hosts saved')
    } catch (e) {
      toast.error('Save failed', { description: formatError(e) })
    } finally {
      setSaving(false)
    }
  }

  function clearAll() {
    setContent('')
    setDirty(true)
    setConfirmClear(false)
  }

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      const target = e.target as HTMLElement | null
      const isEditor = target === editorRef.current
      if (k === 's' && (isEditor || target?.tagName === 'BODY')) {
        e.preventDefault()
        if (dirty && !saving) save()
      } else if (k === 'g' && isEditor) {
        e.preventDefault()
        const input = document.getElementById('known-hosts-goto-input') as HTMLInputElement | null
        input?.focus()
        input?.select()
      }
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, saving, content])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-500" />
          <h1 className="text-lg font-semibold">Known hosts</h1>
          {data && (
            <code className="ml-2 truncate rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {data.path}
            </code>
          )}
          {dirty && (
            <span className="ml-2 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-500">
              unsaved
            </span>
          )}
          {!loading && data && !data.exists && (
            <span className="ml-2 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-sky-500">
              new file
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <form onSubmit={onGotoSubmit} className="flex items-center gap-1">
            <ArrowDownToLine className="h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="known-hosts-goto-input"
              value={gotoValue}
              onChange={(e) => setGotoValue(e.target.value)}
              placeholder="line"
              className="h-8 w-20 px-2 text-xs"
              type="number"
              min={1}
              max={lineCount}
              title="Go to line (Ctrl+G)"
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 px-2 text-xs">
              Go
            </Button>
          </form>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => data && App.OpenPath(data.path.replace(/[\\/][^\\/]+$/, ''))}
            disabled={!data}
            title="Open ~/.ssh in file manager"
          >
            <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
            Reveal
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => (dirty ? setConfirmReload(true) : load())}
            disabled={loading}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Reload
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setConfirmClear(true)}
            disabled={!content}
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Clear
          </Button>
          <Button size="sm" onClick={save} disabled={!dirty || saving}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-card">
        <div
          ref={gutterRef}
          className="select-none overflow-hidden whitespace-pre border-r bg-muted/40 px-3 py-3 text-right font-mono text-xs leading-[1.5rem] text-muted-foreground"
          style={{ minWidth: `${Math.max(2, String(lineCount).length) * 9 + 24}px` }}
          aria-hidden
        >
          {gutterText}
        </div>
        <textarea
          ref={editorRef}
          value={content}
          onChange={handleChange}
          onScroll={syncScroll}
          onKeyUp={(e) => updateCursor(e.currentTarget)}
          onClick={(e) => updateCursor(e.currentTarget)}
          spellCheck={false}
          className={cn(
            'h-full w-full resize-none border-0 bg-transparent px-4 py-3 font-mono text-xs leading-[1.5rem] outline-none',
            'whitespace-pre',
          )}
          placeholder={
            data && !data.exists
              ? 'No known_hosts file yet. Save will create it at the path above.'
              : ''
          }
          wrap="off"
        />
      </div>

      <footer className="flex items-center justify-between border-t bg-background px-6 py-1.5 text-[11px] text-muted-foreground">
        <span>
          Line <strong className="text-foreground">{cursorLine}</strong> · Col{' '}
          <strong className="text-foreground">{cursorCol}</strong>
        </span>
        <span>
          {lineCount} line{lineCount === 1 ? '' : 's'} · {content.length} char
          {content.length === 1 ? '' : 's'}
        </span>
        <span className="text-[10px] uppercase tracking-wider opacity-70">
          Ctrl+S Save · Ctrl+G Go to line
        </span>
      </footer>

      <AlertDialog open={confirmReload} onOpenChange={setConfirmReload}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Reloading from disk will overwrite your current edits.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmReload(false)
                load()
              }}
            >
              Reload
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear known_hosts buffer?</AlertDialogTitle>
            <AlertDialogDescription>
              Empties the editor. The file on disk is not touched until you Save.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={clearAll}
            >
              Clear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
