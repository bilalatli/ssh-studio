import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, Plug, Plus, Trash2, XCircle, AlertTriangle } from 'lucide-react'
import {
  App,
  type ConnectionTestResult,
  type HostDTO,
  type KeyEntryDTO,
  type OptionDTO,
} from '@/lib/api'
import { formatError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  validateForwardBlock,
  type ForwardKind,
  type ForwardLineError,
} from '@/lib/forward-validator'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface Props {
  open: boolean
  title: string
  workspace: string
  isDefault: boolean
  isNew: boolean
  initial: HostDTO
  keysDir: string
  onCancel: () => void
  onSubmit: (host: HostDTO) => Promise<void> | void
}

const HANDLED = new Set([
  'hostname', 'user', 'port', 'addressfamily', 'bindaddress', 'connecttimeout', 'connectionattempts',
  'identityfile', 'identitiesonly', 'pubkeyauthentication', 'passwordauthentication',
  'preferredauthentications', 'certificatefile', 'addkeystoagent', 'forwardagent',
  'localforward', 'remoteforward', 'dynamicforward', 'forwardx11', 'gatewayports',
  'stricthostkeychecking', 'userknownhostsfile', 'checkhostip', 'hashknownhosts',
  'visualhostkey', 'proxyjump', 'proxycommand', 'serveraliveinterval', 'serveralivecountmax',
  'tcpkeepalive', 'compression', 'requesttty', 'remotecommand', 'loglevel',
  'ciphers', 'macs', 'kexalgorithms', 'hostkeyalgorithms',
  'controlmaster', 'controlpath', 'controlpersist',
])

const YES_NO = ['', 'yes', 'no']
const STRICT_HOST = ['', 'yes', 'no', 'accept-new', 'off', 'ask']
const ADDR_FAMILY = ['', 'any', 'inet', 'inet6']
const LOG_LEVEL = ['', 'QUIET', 'FATAL', 'ERROR', 'INFO', 'VERBOSE', 'DEBUG', 'DEBUG1', 'DEBUG2', 'DEBUG3']
const CONTROL_MASTER = ['', 'yes', 'no', 'ask', 'auto', 'autoask']
const REQ_TTY = ['', 'yes', 'no', 'force', 'auto']
const ADD_KEYS = ['', 'yes', 'no', 'ask', 'confirm']

const NONE = '__none__'

interface CustomRow {
  key: string
  value: string
}

interface FormState {
  pattern: string
  match: string
  scalars: Record<string, string>
  identityFiles: string
  localForward: string
  remoteForward: string
  dynamicForward: string
  custom: CustomRow[]
}

function buildInitial(h: HostDTO, isNew: boolean, isDefault: boolean, workspace: string): FormState {
  let patternText = ''
  if (h.patterns && h.patterns.length > 0) {
    if (isNew && !isDefault && h.patterns[0].startsWith(workspace + '.')) {
      patternText = h.patterns[0].slice(workspace.length + 1)
    } else {
      patternText = h.patterns.join(' ')
    }
  }
  const scalars: Record<string, string> = {}
  const identityFiles: string[] = []
  const localForward: string[] = []
  const remoteForward: string[] = []
  const dynamicForward: string[] = []
  const custom: CustomRow[] = []

  for (const o of h.options ?? []) {
    const lk = o.key.toLowerCase()
    switch (lk) {
      case 'identityfile':
        identityFiles.push(o.value)
        break
      case 'localforward':
        localForward.push(o.value)
        break
      case 'remoteforward':
        remoteForward.push(o.value)
        break
      case 'dynamicforward':
        dynamicForward.push(o.value)
        break
      default:
        if (HANDLED.has(lk)) {
          if (!(lk in scalars)) scalars[lk] = o.value
        } else {
          custom.push({ key: o.key, value: o.value })
        }
    }
  }

  return {
    pattern: patternText,
    match: h.match ?? '',
    scalars,
    identityFiles: identityFiles.join('\n'),
    localForward: localForward.join('\n'),
    remoteForward: remoteForward.join('\n'),
    dynamicForward: dynamicForward.join('\n'),
    custom,
  }
}

export function HostFormDialog(props: Props) {
  const { open, title, workspace, isDefault, isNew, initial, keysDir, onCancel, onSubmit } = props

  const [state, setState] = useState<FormState>(() =>
    buildInitial(initial, isNew, isDefault, workspace),
  )
  const [error, setError] = useState<string | null>(null)
  const [keys, setKeys] = useState<KeyEntryDTO[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null)

  useEffect(() => {
    if (open) {
      setState(buildInitial(initial, isNew, isDefault, workspace))
      setError(null)
      setTestResult(null)
    }
  }, [open, initial, isNew, isDefault, workspace])

  useEffect(() => {
    if (!open) return
    App.ListKeys(workspace).then(setKeys).catch(() => setKeys([]))
  }, [open, workspace, keysDir])

  function setScalar(key: string, value: string) {
    setState((s) => ({ ...s, scalars: { ...s.scalars, [key.toLowerCase()]: value } }))
  }
  function getScalar(key: string): string {
    return state.scalars[key.toLowerCase()] ?? ''
  }

  function appendIdentity(p: string) {
    setState((s) => {
      const cur = s.identityFiles.replace(/\n+$/, '')
      const next = cur ? `${cur}\n${p}` : p
      return { ...s, identityFiles: next }
    })
  }

  function setCustom(idx: number, patch: Partial<CustomRow>) {
    setState((s) => {
      const next = [...s.custom]
      next[idx] = { ...next[idx], ...patch }
      return { ...s, custom: next }
    })
  }

  function addCustomRow() {
    setState((s) => ({ ...s, custom: [...s.custom, { key: '', value: '' }] }))
  }

  function removeCustomRow(idx: number) {
    setState((s) => ({ ...s, custom: s.custom.filter((_, i) => i !== idx) }))
  }

  function collectOptions(): OptionDTO[] {
    const opts: OptionDTO[] = []
    const pushScalar = (key: string) => {
      const v = getScalar(key).trim()
      if (v) opts.push({ key, value: v } as OptionDTO)
    }

    pushScalar('HostName')
    pushScalar('User')
    pushScalar('Port')
    pushScalar('AddressFamily')
    pushScalar('BindAddress')
    pushScalar('ConnectTimeout')
    pushScalar('ConnectionAttempts')

    for (const line of state.identityFiles.split('\n')) {
      const v = line.trim()
      if (v) opts.push({ key: 'IdentityFile', value: v } as OptionDTO)
    }
    pushScalar('IdentitiesOnly')
    pushScalar('PubkeyAuthentication')
    pushScalar('PasswordAuthentication')
    pushScalar('PreferredAuthentications')
    pushScalar('CertificateFile')
    pushScalar('AddKeysToAgent')
    pushScalar('ForwardAgent')

    for (const line of state.localForward.split('\n')) {
      const v = line.trim()
      if (v) opts.push({ key: 'LocalForward', value: v } as OptionDTO)
    }
    for (const line of state.remoteForward.split('\n')) {
      const v = line.trim()
      if (v) opts.push({ key: 'RemoteForward', value: v } as OptionDTO)
    }
    for (const line of state.dynamicForward.split('\n')) {
      const v = line.trim()
      if (v) opts.push({ key: 'DynamicForward', value: v } as OptionDTO)
    }
    pushScalar('ForwardX11')
    pushScalar('GatewayPorts')

    pushScalar('StrictHostKeyChecking')
    pushScalar('UserKnownHostsFile')
    pushScalar('CheckHostIP')
    pushScalar('HashKnownHosts')
    pushScalar('VisualHostKey')
    pushScalar('ProxyJump')
    pushScalar('ProxyCommand')
    pushScalar('ServerAliveInterval')
    pushScalar('ServerAliveCountMax')
    pushScalar('TCPKeepAlive')
    pushScalar('Compression')
    pushScalar('RequestTTY')
    pushScalar('RemoteCommand')
    pushScalar('LogLevel')
    pushScalar('Ciphers')
    pushScalar('MACs')
    pushScalar('KexAlgorithms')
    pushScalar('HostKeyAlgorithms')
    pushScalar('ControlMaster')
    pushScalar('ControlPath')
    pushScalar('ControlPersist')

    for (const c of state.custom) {
      const k = c.key.trim()
      const v = c.value.trim()
      if (!k || !v) continue
      opts.push({ key: k, value: v } as OptionDTO)
    }
    return opts
  }

  async function handleSubmit() {
    setError(null)
    const matchVal = state.match.trim()
    const patternRaw = state.pattern.trim()

    let patterns: string[] = []
    let match = ''
    if (matchVal) {
      match = matchVal
    } else {
      if (!patternRaw) {
        setError('Host pattern is required (or fill in Match).')
        return
      }
      if (isNew && !isDefault) {
        patterns = [`${workspace}.${patternRaw}`]
      } else {
        patterns = patternRaw.split(/\s+/).filter(Boolean)
      }
    }

    const fwdProblems: ForwardLineError[] = [
      ...validateForwardBlock(state.localForward, 'local'),
      ...validateForwardBlock(state.remoteForward, 'remote'),
      ...validateForwardBlock(state.dynamicForward, 'dynamic'),
    ]
    if (fwdProblems.length > 0) {
      setError(
        `Fix the forwarding entries before saving — ssh would reject this config (${fwdProblems.length} issue${
          fwdProblems.length === 1 ? '' : 's'
        }).`,
      )
      return
    }

    const out: HostDTO = {
      patterns,
      match,
      options: collectOptions(),
      comments: initial.comments ?? [],
      convertValues: () => undefined,
    } as unknown as HostDTO

    setSubmitting(true)
    try {
      await onSubmit(out)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleTest() {
    setTestResult(null)
    setTesting(true)
    const probe: HostDTO = {
      patterns: [],
      match: state.match.trim(),
      options: collectOptions(),
      comments: [],
      convertValues: () => undefined,
    } as unknown as HostDTO
    try {
      const res = await App.TestConnection(workspace, probe)
      setTestResult(res)
    } catch (e) {
      setTestResult({
        success: false,
        error: formatError(e),
      } as ConnectionTestResult)
    } finally {
      setTesting(false)
    }
  }

  const patternHint = useMemo(() => {
    if (isNew && !isDefault) return `Saved as ${workspace}.<suffix>`
    return 'e.g. myserver, *.example.com (space-separated for multiple)'
  }, [isNew, isDefault, workspace])
  const patternLabel = isNew && !isDefault ? 'Suffix' : 'Host pattern'

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={patternLabel} hint={patternHint}>
            <Input
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={state.pattern}
              onChange={(e) => setState((s) => ({ ...s, pattern: e.target.value }))}
              placeholder={isNew && !isDefault ? 'suffix' : 'e.g. myserver'}
            />
          </Field>
          <Field label="Match (optional)" hint="Leave empty for Host-based entries">
            <Input
              autoComplete="off"
              spellCheck={false}
              value={state.match}
              onChange={(e) => setState((s) => ({ ...s, match: e.target.value }))}
              placeholder="e.g. exec 'test ...'"
            />
          </Field>
        </div>

        <Tabs defaultValue="connection" className="mt-2 flex flex-1 flex-col overflow-hidden">
          <TabsList className="grid grid-cols-5">
            <TabsTrigger value="connection">Connection</TabsTrigger>
            <TabsTrigger value="auth">Auth</TabsTrigger>
            <TabsTrigger value="forwarding">Forwarding</TabsTrigger>
            <TabsTrigger value="advanced">Advanced</TabsTrigger>
            <TabsTrigger value="custom">Custom</TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-auto pr-1">
            <TabsContent value="connection" className="space-y-3 p-1">
              <Field label="HostName" hint="e.g. 192.168.1.10 or host.example.com">
                <Input value={getScalar('HostName')} onChange={(e) => setScalar('HostName', e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="User"><Input value={getScalar('User')} onChange={(e) => setScalar('User', e.target.value)} /></Field>
                <Field label="Port"><Input value={getScalar('Port')} onChange={(e) => setScalar('Port', e.target.value)} placeholder="22" /></Field>
                <SelectField label="AddressFamily" value={getScalar('AddressFamily')} onChange={(v) => setScalar('AddressFamily', v)} options={ADDR_FAMILY} />
                <Field label="BindAddress"><Input value={getScalar('BindAddress')} onChange={(e) => setScalar('BindAddress', e.target.value)} /></Field>
                <Field label="ConnectTimeout" hint="seconds"><Input value={getScalar('ConnectTimeout')} onChange={(e) => setScalar('ConnectTimeout', e.target.value)} /></Field>
                <Field label="ConnectionAttempts"><Input value={getScalar('ConnectionAttempts')} onChange={(e) => setScalar('ConnectionAttempts', e.target.value)} /></Field>
              </div>
            </TabsContent>

            <TabsContent value="auth" className="space-y-3 p-1">
              <Field label="IdentityFile(s)" hint="One path per line. Pick from workspace keys to append.">
                <div className="space-y-2">
                  <Select
                    value=""
                    onValueChange={(v) => v && appendIdentity(v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pick a key from this workspace…" />
                    </SelectTrigger>
                    <SelectContent>
                      {keys.length === 0 ? (
                        <SelectItem value={NONE} disabled>
                          (no keys in this workspace)
                        </SelectItem>
                      ) : (
                        keys.map((k) => (
                          <SelectItem key={k.name} value={k.privatePath}>
                            {k.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <Textarea
                    value={state.identityFiles}
                    onChange={(e) => setState((s) => ({ ...s, identityFiles: e.target.value }))}
                    rows={4}
                    spellCheck={false}
                    className="font-mono text-xs"
                    placeholder="one path per line"
                  />
                </div>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="IdentitiesOnly" value={getScalar('IdentitiesOnly')} onChange={(v) => setScalar('IdentitiesOnly', v)} options={YES_NO} />
                <Field label="CertificateFile"><Input value={getScalar('CertificateFile')} onChange={(e) => setScalar('CertificateFile', e.target.value)} /></Field>
                <SelectField label="PubkeyAuthentication" value={getScalar('PubkeyAuthentication')} onChange={(v) => setScalar('PubkeyAuthentication', v)} options={YES_NO} />
                <SelectField label="PasswordAuthentication" value={getScalar('PasswordAuthentication')} onChange={(v) => setScalar('PasswordAuthentication', v)} options={YES_NO} />
                <Field label="PreferredAuthentications" hint="e.g. publickey,password"><Input value={getScalar('PreferredAuthentications')} onChange={(e) => setScalar('PreferredAuthentications', e.target.value)} /></Field>
                <SelectField label="AddKeysToAgent" value={getScalar('AddKeysToAgent')} onChange={(v) => setScalar('AddKeysToAgent', v)} options={ADD_KEYS} />
                <SelectField label="ForwardAgent" value={getScalar('ForwardAgent')} onChange={(v) => setScalar('ForwardAgent', v)} options={YES_NO} />
              </div>
            </TabsContent>

            <TabsContent value="forwarding" className="space-y-3 p-1">
              <ForwardField
                label="LocalForward"
                kind="local"
                value={state.localForward}
                onChange={(v) => setState((s) => ({ ...s, localForward: v }))}
                placeholder={
                  'one per line: [bind:]local-port  host:remote-port\n' +
                  'e.g. 8080 127.0.0.1:80\n' +
                  '     127.0.0.1:5432 db.internal:5432'
                }
              />
              <ForwardField
                label="RemoteForward"
                kind="remote"
                value={state.remoteForward}
                onChange={(v) => setState((s) => ({ ...s, remoteForward: v }))}
                placeholder={
                  'one per line: [bind:]remote-port  host:local-port\n' +
                  'e.g. 8091 localhost:3008\n' +
                  'NOTE: target needs host:port — bare port is rejected by ssh'
                }
              />
              <ForwardField
                label="DynamicForward"
                kind="dynamic"
                value={state.dynamicForward}
                onChange={(v) => setState((s) => ({ ...s, dynamicForward: v }))}
                placeholder={'one per line: [bind:]port\ne.g. 1080 or 0.0.0.0:1080'}
              />
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="ForwardX11" value={getScalar('ForwardX11')} onChange={(v) => setScalar('ForwardX11', v)} options={YES_NO} />
                <SelectField label="GatewayPorts" value={getScalar('GatewayPorts')} onChange={(v) => setScalar('GatewayPorts', v)} options={YES_NO} />
              </div>
            </TabsContent>

            <TabsContent value="advanced" className="space-y-3 p-1">
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="StrictHostKeyChecking" value={getScalar('StrictHostKeyChecking')} onChange={(v) => setScalar('StrictHostKeyChecking', v)} options={STRICT_HOST} />
                <Field label="UserKnownHostsFile"><Input value={getScalar('UserKnownHostsFile')} onChange={(e) => setScalar('UserKnownHostsFile', e.target.value)} /></Field>
                <SelectField label="CheckHostIP" value={getScalar('CheckHostIP')} onChange={(v) => setScalar('CheckHostIP', v)} options={YES_NO} />
                <SelectField label="HashKnownHosts" value={getScalar('HashKnownHosts')} onChange={(v) => setScalar('HashKnownHosts', v)} options={YES_NO} />
                <SelectField label="VisualHostKey" value={getScalar('VisualHostKey')} onChange={(v) => setScalar('VisualHostKey', v)} options={YES_NO} />
                <Field label="ProxyJump" hint="e.g. user@bastion:22"><Input value={getScalar('ProxyJump')} onChange={(e) => setScalar('ProxyJump', e.target.value)} /></Field>
                <Field label="ProxyCommand"><Input value={getScalar('ProxyCommand')} onChange={(e) => setScalar('ProxyCommand', e.target.value)} /></Field>
                <Field label="ServerAliveInterval" hint="seconds"><Input value={getScalar('ServerAliveInterval')} onChange={(e) => setScalar('ServerAliveInterval', e.target.value)} /></Field>
                <Field label="ServerAliveCountMax"><Input value={getScalar('ServerAliveCountMax')} onChange={(e) => setScalar('ServerAliveCountMax', e.target.value)} /></Field>
                <SelectField label="TCPKeepAlive" value={getScalar('TCPKeepAlive')} onChange={(v) => setScalar('TCPKeepAlive', v)} options={YES_NO} />
                <SelectField label="Compression" value={getScalar('Compression')} onChange={(v) => setScalar('Compression', v)} options={YES_NO} />
                <SelectField label="RequestTTY" value={getScalar('RequestTTY')} onChange={(v) => setScalar('RequestTTY', v)} options={REQ_TTY} />
                <Field label="RemoteCommand"><Input value={getScalar('RemoteCommand')} onChange={(e) => setScalar('RemoteCommand', e.target.value)} /></Field>
                <SelectField label="LogLevel" value={getScalar('LogLevel')} onChange={(v) => setScalar('LogLevel', v)} options={LOG_LEVEL} />
                <Field label="Ciphers" hint="comma-separated"><Input value={getScalar('Ciphers')} onChange={(e) => setScalar('Ciphers', e.target.value)} /></Field>
                <Field label="MACs" hint="comma-separated"><Input value={getScalar('MACs')} onChange={(e) => setScalar('MACs', e.target.value)} /></Field>
                <Field label="KexAlgorithms" hint="comma-separated"><Input value={getScalar('KexAlgorithms')} onChange={(e) => setScalar('KexAlgorithms', e.target.value)} /></Field>
                <Field label="HostKeyAlgorithms" hint="comma-separated"><Input value={getScalar('HostKeyAlgorithms')} onChange={(e) => setScalar('HostKeyAlgorithms', e.target.value)} /></Field>
                <SelectField label="ControlMaster" value={getScalar('ControlMaster')} onChange={(v) => setScalar('ControlMaster', v)} options={CONTROL_MASTER} />
                <Field label="ControlPath" hint="e.g. ~/.ssh/cm-%r@%h:%p"><Input value={getScalar('ControlPath')} onChange={(e) => setScalar('ControlPath', e.target.value)} /></Field>
                <Field label="ControlPersist" hint="e.g. 10m or yes"><Input value={getScalar('ControlPersist')} onChange={(e) => setScalar('ControlPersist', e.target.value)} /></Field>
              </div>
            </TabsContent>

            <TabsContent value="custom" className="space-y-2 p-1">
              <p className="text-xs text-muted-foreground">
                Free-form SSH options not covered in other tabs. Both key and value are required.
              </p>
              <div className="space-y-2">
                {state.custom.length === 0 && (
                  <p className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                    No custom options.
                  </p>
                )}
                {state.custom.map((row, i) => (
                  <div key={i} className="grid grid-cols-[1fr_2fr_auto] items-center gap-2">
                    <Input
                      placeholder="Key"
                      value={row.key}
                      onChange={(e) => setCustom(i, { key: e.target.value })}
                    />
                    <Input
                      placeholder="Value"
                      value={row.value}
                      onChange={(e) => setCustom(i, { value: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => removeCustomRow(i)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addCustomRow}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add option
              </Button>
            </TabsContent>
          </div>
        </Tabs>

        {testResult && <TestResultBanner result={testResult} />}
        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="!justify-between gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={handleTest}
            disabled={testing || submitting}
          >
            {testing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plug className="mr-2 h-4 w-4" />
            )}
            {testing ? 'Testing…' : 'Test connection'}
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onCancel} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface TestResultBannerProps {
  result: ConnectionTestResult
}
function TestResultBanner({ result }: TestResultBannerProps) {
  const ok = result.success
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-md border px-3 py-2 text-sm',
        ok
          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 dark:text-emerald-300'
          : 'border-destructive/40 bg-destructive/10 text-destructive',
      )}
    >
      <div className="flex items-center gap-2 font-medium">
        {ok ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0" />
        )}
        {ok
          ? `Connected${result.latencyMs ? ` in ${result.latencyMs} ms` : ''}`
          : 'Connection failed'}
        {ok && result.authMethod && (
          <span className="ml-auto text-xs font-normal opacity-80">
            auth: {result.authMethod}
          </span>
        )}
      </div>
      {ok && result.serverVersion && (
        <p className="break-all font-mono text-xs opacity-90">{result.serverVersion}</p>
      )}
      {!ok && result.error && (
        <p className="break-words text-xs opacity-90">{result.error}</p>
      )}
      {result.warning && (
        <p className="flex items-start gap-1 text-[11px] opacity-70">
          <AlertTriangle className="mt-[2px] h-3 w-3 shrink-0" />
          <span>{result.warning}</span>
        </p>
      )}
    </div>
  )
}

interface FieldProps {
  label: string
  hint?: string
  children: React.ReactNode
}
function Field({ label, hint, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

interface SelectFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  options: readonly string[]
}
function SelectField({ label, value, onChange, options }: SelectFieldProps) {
  return (
    <Field label={label}>
      <Select value={value === '' ? NONE : value} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
        <SelectTrigger>
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o || NONE} value={o === '' ? NONE : o}>
              {o === '' ? '— (unset)' : o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}

interface ForwardFieldProps {
  label: string
  kind: ForwardKind
  value: string
  onChange: (v: string) => void
  placeholder?: string
}
function ForwardField({ label, kind, value, onChange, placeholder }: ForwardFieldProps) {
  const errors = validateForwardBlock(value, kind)
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Textarea
        rows={3}
        spellCheck={false}
        className={cn(
          'font-mono text-xs',
          errors.length > 0 && 'border-destructive focus-visible:ring-destructive',
        )}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {errors.length > 0 && (
        <ul className="space-y-0.5 text-[11px] text-destructive">
          {errors.map((err, i) => (
            <li key={i}>
              <span className="font-mono opacity-80">line {err.line}:</span> {err.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
