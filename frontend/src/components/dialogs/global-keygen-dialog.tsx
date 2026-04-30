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
}

export function GlobalKeygenDialog({ open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> Generate SSH key
          </DialogTitle>
          <DialogDescription>
            Generated natively. Saved under the chosen workspace's <code>keys/</code> folder.
          </DialogDescription>
        </DialogHeader>
        <KeygenForm
          onGenerated={() => onOpenChange(false)}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
