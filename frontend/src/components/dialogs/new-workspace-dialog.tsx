import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { App } from '@/lib/api'
import { useAppStore } from '@/store/app-store'
import { workspaceNameSchema } from '@/lib/validators'
import { formatError } from '@/lib/errors'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const schema = z.object({ name: workspaceNameSchema })
type FormValues = z.infer<typeof schema>

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
}

export function NewWorkspaceDialog({ open, onOpenChange }: Props) {
  const refresh = useAppStore((s) => s.refreshWorkspaces)
  const select = useAppStore((s) => s.selectWorkspace)
  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
  })

  async function onSubmit(values: FormValues) {
    setSubmitting(true)
    try {
      await App.CreateWorkspace(values.name)
      toast.success(`Workspace '${values.name}' created`)
      await refresh()
      select(values.name)
      reset()
      onOpenChange(false)
    } catch (e: unknown) {
      toast.error(`Could not create workspace: ${formatError(e)}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset()
        onOpenChange(v)
      }}
    >
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New workspace</DialogTitle>
            <DialogDescription>
              Created under <code>~/.ssh/config.d/&lt;name&gt;/</code>. Hosts here will be saved
              with the pattern <code>&lt;name&gt;.&lt;suffix&gt;</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ws-name">Name</Label>
            <Input
              id="ws-name"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. work, prod, lab"
              {...register('name')}
            />
            {errors.name ? (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Lowercase letters, digits, <code>_</code> and <code>-</code>; must start with a
                letter.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

