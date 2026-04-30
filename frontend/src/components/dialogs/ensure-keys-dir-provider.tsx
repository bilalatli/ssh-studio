import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { toast } from 'sonner'
import { App } from '@/lib/api'
import { formatError } from '@/lib/errors'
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

type EnsureFn = (workspace: string, keysDir: string) => Promise<boolean>

const Ctx = createContext<EnsureFn | null>(null)

interface PendingRequest {
  workspace: string
  keysDir: string
  resolve: (ok: boolean) => void
}

interface Props {
  children: React.ReactNode
}

export function EnsureKeysDirProvider({ children }: Props) {
  const [pending, setPending] = useState<PendingRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const pendingRef = useRef<PendingRequest | null>(null)

  const ensure = useCallback<EnsureFn>(async (workspace, keysDir) => {
    try {
      const exists = await App.KeysDirExists(workspace)
      if (exists) return true
    } catch (e) {
      toast.error('Failed to check keys folder', { description: formatError(e) })
      return false
    }
    return new Promise<boolean>((resolve) => {
      const req: PendingRequest = { workspace, keysDir, resolve }
      pendingRef.current = req
      setPending(req)
    })
  }, [])

  function settle(ok: boolean) {
    const req = pendingRef.current
    pendingRef.current = null
    setPending(null)
    req?.resolve(ok)
  }

  async function onConfirm() {
    if (!pending) return
    setBusy(true)
    try {
      await App.EnsureKeysDir(pending.workspace)
      settle(true)
    } catch (e) {
      toast.error('Could not create keys folder', { description: formatError(e) })
      settle(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Ctx.Provider value={ensure}>
      {children}
      <AlertDialog
        open={!!pending}
        onOpenChange={(v) => {
          if (!v && !busy) settle(false)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create keys folder?</AlertDialogTitle>
            <AlertDialogDescription>
              The keys directory for workspace <code>{pending?.workspace}</code> doesn't exist
              yet. Create it now?
              <br />
              <span className="mt-2 block break-all rounded bg-muted px-2 py-1 font-mono text-xs">
                {pending?.keysDir}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm} disabled={busy}>
              {busy ? 'Creating…' : 'Create folder'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  )
}

export function useEnsureKeysDir(): EnsureFn {
  const fn = useContext(Ctx)
  if (!fn) throw new Error('useEnsureKeysDir must be used inside EnsureKeysDirProvider')
  return fn
}
