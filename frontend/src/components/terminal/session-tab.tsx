import { useEffect, useRef, useState } from 'react'
import { CircleAlert, Info, Palette, Pencil, Server, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { App, type TerminalTheme } from '@/lib/api'
import { useTerminalStore, type ConnectionTab } from '@/store/terminal-store'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

interface Props {
  tab: ConnectionTab
  active: boolean
  onSelect: () => void
  onRequestInfo: (tab: ConnectionTab) => void
}

export function SessionTab({ tab, active, onSelect, onRequestInfo }: Props) {
  const rename = useTerminalStore((s) => s.rename)
  const close = useTerminalStore((s) => s.close)
  const setTheme = useTerminalStore((s) => s.setTheme)

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(tab.title)
  const [presets, setPresets] = useState<TerminalTheme[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setDraft(tab.title)
  }, [tab.title])

  useEffect(() => {
    if (presets.length === 0) {
      App.PresetTerminalThemes()
        .then((list) => setPresets(list ?? []))
        .catch(() => {})
    }
  }, [presets.length])

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const dotColor = tab.theme?.background || tab.theme?.foreground || '#666'

  function handleClose(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    void close(tab.id)
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            'group flex select-none items-center gap-2 rounded-md border px-2 py-1.5 text-xs transition-colors',
            active
              ? 'border-primary/40 bg-accent text-foreground'
              : 'border-transparent hover:bg-accent/50',
          )}
          onClick={onSelect}
          onDoubleClick={(e) => {
            e.stopPropagation()
            setEditing(true)
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: dotColor }}
            aria-hidden
          />
          {tab.isSSH ? <Server className="h-3 w-3 shrink-0 opacity-70" /> : null}
          {editing ? (
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const t = draft.trim()
                  if (t) rename(tab.id, t)
                  setEditing(false)
                } else if (e.key === 'Escape') {
                  setDraft(tab.title)
                  setEditing(false)
                }
              }}
              onBlur={() => {
                const t = draft.trim()
                if (t && t !== tab.title) rename(tab.id, t)
                setEditing(false)
              }}
              className="w-32 rounded bg-background px-1 py-0.5 text-xs outline-none ring-1 ring-ring"
            />
          ) : (
            <span className="max-w-[160px] truncate font-medium">{tab.title}</span>
          )}
          {tab.exited && (
            <span title={`Disconnected (exit ${tab.exitCode})`}>
              <CircleAlert className="h-3.5 w-3.5 shrink-0 text-destructive" />
            </span>
          )}
          {tab.isSSH && tab.ssh && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onRequestInfo(tab)
              }}
              className="rounded p-0.5 opacity-70 hover:bg-accent hover:opacity-100"
              title="Connection info"
            >
              <Info className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            onMouseDown={(e) => e.stopPropagation()}
            className="ml-0.5 rounded p-0.5 opacity-60 hover:bg-destructive/20 hover:opacity-100"
            title="Close tab"
            aria-label="Close tab"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel className="max-w-[200px] truncate">{tab.title}</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => setEditing(true)}>
          <Pencil className="mr-2 h-3.5 w-3.5" /> Rename
        </ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Palette className="mr-2 h-3.5 w-3.5" /> Theme
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuLabel>Override</ContextMenuLabel>
            {presets.map((t) => (
              <ContextMenuItem
                key={t.name || `${t.background}-${t.foreground}`}
                onClick={() => setTheme(tab.id, t)}
              >
                <span
                  className="mr-2 h-3 w-3 rounded-full border"
                  style={{ backgroundColor: t.background }}
                />
                {t.name || 'Custom'}
              </ContextMenuItem>
            ))}
            <ContextMenuSeparator />
            <ContextMenuItem onClick={() => setTheme(tab.id, null)}>
              Use profile theme
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        {tab.isSSH && tab.ssh && (
          <ContextMenuItem onClick={() => onRequestInfo(tab)}>
            <Info className="mr-2 h-3.5 w-3.5" /> Connection info
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => close(tab.id)}
        >
          <X className="mr-2 h-3.5 w-3.5" /> Close tab
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

