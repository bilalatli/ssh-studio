import { KeyRound } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { KeygenForm } from './keygen-form'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  workspace: string
  onGenerated?: () => void
}

export function WorkspaceKeygenDialog({ open, onOpenChange, workspace, onGenerated }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> Generate SSH key
          </DialogTitle>
          <DialogDescription>
            New key will be saved under this workspace's <code>keys/</code> folder.
          </DialogDescription>
        </DialogHeader>
        <KeygenForm
          defaultWorkspace={workspace}
          workspaceLocked
          onGenerated={() => {
            onGenerated?.()
            onOpenChange(false)
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
