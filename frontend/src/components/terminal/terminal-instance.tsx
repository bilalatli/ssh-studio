import { useEffect, useRef } from 'react'
import { Terminal } from 'xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import 'xterm/css/xterm.css'
import { App, type TerminalTheme } from '@/lib/api'
import { EventsOn, EventsOff } from '../../../wailsjs/runtime/runtime'
import { cn } from '@/lib/utils'

interface Props {
  id: string
  active: boolean
  theme: TerminalTheme | null
  fontFamily?: string
  fontSize?: number
}

const FALLBACK_THEME = {
  foreground: '#e5e7eb',
  background: '#161a1f',
  cursor: '#e5e7eb',
  selectionBackground: '#3a3f4b',
}

function toXtermTheme(t: TerminalTheme | null) {
  if (!t) return FALLBACK_THEME
  return {
    foreground: t.foreground || FALLBACK_THEME.foreground,
    background: t.background || FALLBACK_THEME.background,
    cursor: t.cursor || FALLBACK_THEME.cursor,
    cursorAccent: t.cursorAccent,
    selectionBackground: t.selection || FALLBACK_THEME.selectionBackground,
    black: t.black,
    red: t.red,
    green: t.green,
    yellow: t.yellow,
    blue: t.blue,
    magenta: t.magenta,
    cyan: t.cyan,
    white: t.white,
    brightBlack: t.brightBlack,
    brightRed: t.brightRed,
    brightGreen: t.brightGreen,
    brightYellow: t.brightYellow,
    brightBlue: t.brightBlue,
    brightMagenta: t.brightMagenta,
    brightCyan: t.brightCyan,
    brightWhite: t.brightWhite,
  }
}

export function TerminalInstance({ id, active, theme, fontFamily, fontSize }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const term = new Terminal({
      theme: toXtermTheme(theme),
      fontFamily: fontFamily ?? 'Cascadia Mono, Consolas, Menlo, monospace',
      fontSize: fontSize ?? 13,
      cursorBlink: true,
      scrollback: 5000,
      allowProposedApi: true,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(new WebLinksAddon())
    term.open(el)
    try {
      fit.fit()
    } catch {
      // fit can throw if container has zero size; the ResizeObserver will retry
    }
    termRef.current = term
    fitRef.current = fit

    let disposed = false
    const dataEvent = `terminal:data:${id}`
    const offData = EventsOn(dataEvent, (chunk: string) => {
      if (disposed) return
      try {
        term.write(chunk)
      } catch {
        // terminal may be in a transient bad state; drop chunk
      }
    })

    const inputDispose = term.onData((data) => {
      App.WriteToTerminal(id, data).catch(() => {})
    })
    const resizeDispose = term.onResize(({ cols, rows }) => {
      App.ResizeTerminal(id, cols, rows).catch(() => {})
    })

    const ro = new ResizeObserver(() => {
      if (disposed) return
      try {
        fit.fit()
      } catch {
        // ignore — element may be hidden
      }
    })
    ro.observe(el)

    return () => {
      // Mark as disposed first so any in-flight events from Wails get dropped
      // before we touch the underlying xterm/canvas state.
      disposed = true
      try {
        ro.disconnect()
      } catch {}
      try {
        if (typeof offData === 'function') offData()
        else EventsOff(dataEvent)
      } catch {}
      try {
        inputDispose.dispose()
      } catch {}
      try {
        resizeDispose.dispose()
      } catch {}
      // xterm.js dispose can throw mid-React-commit on a renderer that's
      // mid-paint (Windows + WebView2). Defer it so React finishes its commit
      // first, then tear xterm down on its own task.
      setTimeout(() => {
        try {
          term.dispose()
        } catch {}
      }, 0)
      termRef.current = null
      fitRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!termRef.current) return
    termRef.current.options.theme = toXtermTheme(theme)
  }, [theme])

  useEffect(() => {
    if (!termRef.current) return
    if (fontFamily) termRef.current.options.fontFamily = fontFamily
    if (fontSize) termRef.current.options.fontSize = fontSize
  }, [fontFamily, fontSize])

  useEffect(() => {
    if (!active) return
    // The instance may have been hidden via visibility:hidden while the user
    // was on another view/tab. xterm.js skips redraws while invisible, so we
    // re-fit (in case the layout changed) and force a refresh from the
    // scrollback buffer once the element is back on screen.
    const raf = requestAnimationFrame(() => {
      try {
        fitRef.current?.fit()
      } catch {
        // ignore — element may not yet have non-zero dimensions
      }
      const term = termRef.current
      if (term) {
        try {
          term.refresh(0, term.rows - 1)
        } catch {
          // ignore
        }
        term.focus()
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [active])

  return (
    <div
      ref={containerRef}
      className={cn('h-full w-full overflow-hidden rounded-md border bg-black')}
    />
  )
}
