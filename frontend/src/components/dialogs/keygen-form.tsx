import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { App, type WorkspaceInfo } from '@/lib/api'
import { useAppStore } from '@/store/app-store'
import { keyFilenameSchema } from '@/lib/validators'
import { formatError } from '@/lib/errors'
import { useEnsureKeysDir } from '@/components/dialogs/ensure-keys-dir-provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const KEY_TYPES = ['ed25519', 'rsa', 'ecdsa'] as const
type KeyType = (typeof KEY_TYPES)[number]

const RSA_BITS = ['2048', '3072', '4096'] as const
const ECDSA_BITS = ['256', '384', '521'] as const

const baseSchema = z.object({
  workspace: z.string().min(1, 'Workspace is required'),
  type: z.enum(KEY_TYPES),
  bits: z.string().optional(),
  filename: keyFilenameSchema,
  comment: z.string().optional(),
})
type FormValues = z.infer<typeof baseSchema>

interface Props {
  defaultWorkspace?: string
  workspaceLocked?: boolean
  onGenerated?: (privatePath: string, publicPath: string) => void
  onCancel?: () => void
}

export function KeygenForm({ defaultWorkspace, workspaceLocked, onGenerated, onCancel }: Props) {
  const workspaces = useAppStore((s) => s.workspaces)
  const refreshWs = useAppStore((s) => s.refreshWorkspaces)
  const ensureKeysDir = useEnsureKeysDir()

  useEffect(() => {
    if (workspaces.length === 0) refreshWs()
  }, [workspaces.length, refreshWs])

  const [submitting, setSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(baseSchema),
    defaultValues: {
      workspace: defaultWorkspace ?? '',
      type: 'ed25519',
      bits: '',
      filename: 'id_ed25519',
      comment: '',
    },
  })

  const type = watch('type')

  useEffect(() => {
    App.DefaultKeyFilename(type)
      .then((fn) => setValue('filename', fn))
      .catch(() => {})
    if (type === 'rsa') setValue('bits', '3072')
    else if (type === 'ecdsa') setValue('bits', '256')
    else setValue('bits', '')
  }, [type, setValue])

  async function onSubmit(values: FormValues) {
    const ws = workspaces.find((w) => w.name === values.workspace)
    if (ws && !(await ensureKeysDir(ws.name, ws.keysDir))) {
      return
    }
    setSubmitting(true)
    try {
      const res = await App.GenerateKey({
        workspace: values.workspace,
        filename: values.filename,
        type: values.type,
        bits: values.bits ? parseInt(values.bits, 10) : 0,
        comment: values.comment ?? '',
      } as never)
      toast.success('Key generated', { description: res.privatePath })
      onGenerated?.(res.privatePath, res.publicPath)
    } catch (e) {
      toast.error('Key generation failed', { description: formatError(e) })
    } finally {
      setSubmitting(false)
    }
  }

  const bitsOptions: readonly string[] =
    type === 'rsa' ? RSA_BITS : type === 'ecdsa' ? ECDSA_BITS : []

  const wsValue = watch('workspace')

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Field
        label="Workspace"
        error={errors.workspace?.message}
        hint={workspaceLocked ? 'Locked to current workspace' : undefined}
      >
        <Select
          value={wsValue}
          onValueChange={(v) => setValue('workspace', v, { shouldValidate: true })}
          disabled={workspaceLocked}
        >
          <SelectTrigger>
            <SelectValue placeholder="Pick a workspace" />
          </SelectTrigger>
          <SelectContent>
            {workspaces.map((w: WorkspaceInfo) => (
              <SelectItem key={w.name} value={w.name}>
                {w.name}
                {w.isDefault ? '  (default)' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Key type" error={errors.type?.message}>
          <Select
            value={type}
            onValueChange={(v) => setValue('type', v as KeyType, { shouldValidate: true })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KEY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Bits" hint={bitsOptions.length === 0 ? 'N/A for ed25519' : undefined}>
          <Select
            value={watch('bits') ?? ''}
            onValueChange={(v) => setValue('bits', v)}
            disabled={bitsOptions.length === 0}
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {bitsOptions.map((b) => (
                <SelectItem key={b} value={b}>
                  {b}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field label="Filename" error={errors.filename?.message}>
        <Input autoComplete="off" spellCheck={false} {...register('filename')} />
      </Field>

      <Field label="Comment" hint="Stored at the end of the .pub file">
        <Input autoComplete="off" {...register('comment')} />
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Generating…' : 'Generate'}
        </Button>
      </div>
    </form>
  )
}

interface FieldProps {
  label: string
  error?: string
  hint?: string
  children: React.ReactNode
}
function Field({ label, error, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}
