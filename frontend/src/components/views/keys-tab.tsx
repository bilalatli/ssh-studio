import { useCallback, useEffect, useState } from 'react'
import {
  Copy,
  FolderOpen,
  KeyRound,
  RefreshCw,
  Trash2,
  FileText,
  CircleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { App, type KeyEntryDTO } from '@/lib/api'
import { formatError } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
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
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/app-store'
import { useEnsureKeysDir } from '@/components/dialogs/ensure-keys-dir-provider'

interface Props {
  workspace: string
  reloadKey: number
  onAfterChange: () => void
  onGenerateClick: () => void
}

export function KeysTab({ workspace, reloadKey, onAfterChange, onGenerateClick }: Props) {
  const ws = useAppStore((s) => s.workspaces.find((w) => w.name === workspace))
  const ensureKeysDir = useEnsureKeysDir()

  async function openKeysFolder() {
    if (!ws) return
    if (await ensureKeysDir(ws.name, ws.keysDir)) {
      App.OpenPath(ws.keysDir)
    }
  }

  const [keys, setKeys] = useState<KeyEntryDTO[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [pubText, setPubText] = useState('')
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const list = (await App.ListKeys(workspace)) ?? []
      setKeys(list)
      if (selected && !list.some((k) => k.name === selected)) {
        setSelected(null)
        setPubText('')
      }
    } catch (e) {
      toast.error('Failed to list keys', { description: formatError(e) })
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace])

  useEffect(() => {
    reload()
  }, [reload, reloadKey])

  useEffect(() => {
    if (!selected) {
      setPubText('')
      return
    }
    const k = keys.find((x) => x.name === selected)
    if (!k) {
      setPubText('')
      return
    }
    if (!k.hasPublic) {
      setPubText(`(no .pub file found for ${k.name})`)
      return
    }
    App.ReadPublicKey(workspace, selected)
      .then(setPubText)
      .catch((e) => setPubText(`Error: ${formatError(e)}`))
  }, [selected, keys, workspace])

  async function copyPub() {
    if (!selected) return
    try {
      const text = await App.ReadPublicKey(workspace, selected)
      await App.CopyToClipboard(text.trim())
      toast.success('Public key copied')
    } catch (e) {
      toast.error('Copy failed', { description: formatError(e) })
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    try {
      await App.DeleteKey(workspace, pendingDelete)
      toast.success(`Deleted ${pendingDelete}`)
      setPendingDelete(null)
      setSelected(null)
      onAfterChange()
    } catch (e) {
      toast.error('Delete failed', { description: formatError(e) })
    }
  }

  return (
    <div className="flex h-full min-h-0 w-full gap-4">
      <div className="flex w-72 shrink-0 flex-col rounded-md border">
        <div className="flex items-center gap-1 border-b p-2">
          <Button size="sm" onClick={onGenerateClick} className="flex-1">
            <KeyRound className="mr-1.5 h-3.5 w-3.5" /> Generate
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={openKeysFolder}
            disabled={!ws}
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="ghost" onClick={reload} disabled={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {keys.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-xs text-muted-foreground">
              No keys in this workspace yet.
            </div>
          ) : (
            <ul>
              {keys.map((k) => (
                <li key={k.name}>
                  <button
                    type="button"
                    onClick={() => setSelected(k.name)}
                    className={cn(
                      'flex w-full flex-col gap-0.5 border-b px-3 py-2 text-left transition-colors hover:bg-accent',
                      selected === k.name && 'bg-accent',
                    )}
                  >
                    <span className="truncate text-sm font-medium">{k.name}</span>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      {k.hasPublic ? (
                        <>
                          <FileText className="h-3 w-3" /> {k.name}.pub
                        </>
                      ) : (
                        <>
                          <CircleAlert className="h-3 w-3" /> no .pub file
                        </>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">
          {keys.length} key(s)
        </div>
      </div>

      <div className="flex flex-1 flex-col rounded-md border">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <div className="flex flex-col">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Public key
            </span>
            <span className="text-sm font-medium">
              {selected ? `${selected}.pub` : '— select a key —'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" disabled={!selected} onClick={copyPub}>
              <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={!selected}
              onClick={() => selected && setPendingDelete(selected)}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
        <Textarea
          value={pubText}
          readOnly
          spellCheck={false}
          className="flex-1 resize-none rounded-none border-0 font-mono text-xs"
          placeholder="Select a key to view its public key contents."
        />
      </div>

      <AlertDialog open={!!pendingDelete} onOpenChange={(v) => !v && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete key '{pendingDelete}'?</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently removes the private key file and its <code>.pub</code> sibling.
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
