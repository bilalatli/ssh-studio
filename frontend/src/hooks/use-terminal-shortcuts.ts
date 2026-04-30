import { useEffect } from 'react'
import { toast } from 'sonner'
import { useTerminalStore } from '@/store/terminal-store'
import { useAppStore } from '@/store/app-store'
import { formatError } from '@/lib/errors'

// Terminal shortcuts mirror what users expect from VS Code / Windows Terminal:
//   Ctrl+T          → new tab using the default profile
//   Ctrl+W          → close active tab
//   Ctrl+Tab        → next tab
//   Ctrl+Shift+Tab  → previous tab
// All combos are no-ops while focus is in a contenteditable / form input so
// they don't fight typing in the host form, etc.
export function useTerminalShortcuts() {
  const open = useTerminalStore((s) => s.open)
  const closeActive = useTerminalStore((s) => s.closeActive)
  const cycleTab = useTerminalStore((s) => s.cycleTab)
  const showConnections = useAppStore((s) => s.showConnections)

  useEffect(() => {
    function isTextField(t: EventTarget | null): boolean {
      if (!(t instanceof HTMLElement)) return false
      const tag = t.tagName.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
      if (t.isContentEditable) return true
      // xterm.js renders into a div with role=presentation; allow shortcuts
      // there since the terminal itself doesn't natively use Ctrl+T/W/Tab.
      return false
    }

    function handler(e: KeyboardEvent) {
      if (!e.ctrlKey && !e.metaKey) return
      if (isTextField(e.target)) return

      if (e.key === 'Tab') {
        e.preventDefault()
        showConnections()
        cycleTab(e.shiftKey ? -1 : 1)
        return
      }
      const k = e.key.toLowerCase()
      if (k === 't') {
        e.preventDefault()
        open({})
          .then(() => showConnections())
          .catch((err) => toast.error('Could not open terminal', { description: formatError(err) }))
      } else if (k === 'w') {
        e.preventDefault()
        closeActive()
      }
    }

    // Capture phase so we run before WebView2's default Ctrl+W handler tries
    // to close the window.
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [open, closeActive, cycleTab, showConnections])
}
