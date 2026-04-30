import { useState } from 'react'
import { Archive, Download, Upload, FolderOpen } from 'lucide-react'
import { toast } from 'sonner'
import { App } from '@/lib/api'
import { formatError } from '@/lib/errors'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import { Button } from '@/components/ui/button'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
}

export function BackupDialog({ open, onOpenChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [pendingRestore, setPendingRestore] = useState<string | null>(null)
  const [lastBackup, setLastBackup] = useState<string | null>(null)

  async function createBackup() {
    setBusy(true)
    try {
      const dest = await App.PickSaveZipFile(
        'Save backup as',
        `ssh_backup_${timestamp()}.zip`,
      )
      if (!dest) {
        return
      }
      const path = await App.CreateBackup(dest)
      setLastBackup(path)
      toast.success('Backup created', { description: path })
    } catch (e) {
      toast.error('Backup failed', { description: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  async function pickRestore() {
    try {
      const path = await App.PickZipFile('Choose backup zip')
      if (path) setPendingRestore(path)
    } catch (e) {
      toast.error('Could not open file picker', { description: formatError(e) })
    }
  }

  async function confirmRestore() {
    if (!pendingRestore) return
    setBusy(true)
    try {
      await App.RestoreBackup(pendingRestore)
      toast.success('Backup restored', { description: pendingRestore })
      setPendingRestore(null)
      onOpenChange(false)
    } catch (e) {
      toast.error('Restore failed', { description: formatError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Archive className="h-5 w-5" /> Backup &amp; Restore
            </DialogTitle>
            <DialogDescription>
              Bundles <code>~/.ssh/config</code> and <code>~/.ssh/config.d/</code> into a single
              zip. Restoring will overwrite existing files in those locations.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <Button onClick={createBackup} disabled={busy} className="justify-start">
              <Download className="mr-2 h-4 w-4" /> Create backup zip…
            </Button>
            <Button
              onClick={pickRestore}
              disabled={busy}
              variant="secondary"
              className="justify-start"
            >
              <Upload className="mr-2 h-4 w-4" /> Restore from zip…
            </Button>
            {lastBackup && (
              <button
                type="button"
                onClick={() => App.OpenPath(directoryOf(lastBackup))}
                className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-left text-xs text-muted-foreground hover:bg-accent"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="flex-1 truncate">{lastBackup}</span>
                <span>Reveal</span>
              </button>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingRestore} onOpenChange={(v) => !v && setPendingRestore(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore from backup?</AlertDialogTitle>
            <AlertDialogDescription>
              This will overwrite files in <code>~/.ssh/config</code> and{' '}
              <code>~/.ssh/config.d/</code> from:
              <br />
              <span className="mt-1 block break-all rounded bg-muted px-2 py-1 text-xs">
                {pendingRestore}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRestore} disabled={busy}>
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function directoryOf(p: string): string {
  const idx = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'))
  return idx > 0 ? p.slice(0, idx) : p
}

function timestamp(): string {
  const d = new Date()
  const pad = (n: number) => n.toString().padStart(2, '0')
  return (
    d.getFullYear().toString() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '_' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  )
}
