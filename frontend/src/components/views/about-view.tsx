import {
  FolderTree,
  KeyRound,
  Layers,
  ShieldCheck,
  TerminalSquare,
  Wrench,
} from 'lucide-react'

export function AboutView() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 items-center border-b px-6">
        <h1 className="text-lg font-semibold">About</h1>
      </header>
      <div className="flex-1 overflow-auto p-8">
        <div className="mx-auto max-w-3xl space-y-8">
          <section className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold">SSH Studio</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                A workspace-organized desktop tool for managing SSH configurations,
                identity keys, host-key trust, and embedded terminals — without ever
                touching files outside the directories the app owns.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              What it does
            </h3>
            <Feature
              icon={<FolderTree className="h-4 w-4" />}
              title="Workspaces"
              body="Each workspace owns its own .sshconfig file and keys/ folder under ~/.ssh/config.d/<workspace>/. Hosts in non-default workspaces are auto-prefixed (e.g. prod.web) so aliases stay namespaced. The default workspace mirrors your existing ~/.ssh/config and writes patterns as-is."
            />
            <Feature
              icon={<KeyRound className="h-4 w-4" />}
              title="Native key generation"
              body="ed25519, RSA, ECDSA — all generated in-process with golang.org/x/crypto/ssh. No ssh-keygen binary required, no shell-out path."
            />
            <Feature
              icon={<TerminalSquare className="h-4 w-4" />}
              title="Embedded terminals"
              body="Open any host in a real PTY-backed terminal tab, customisable per profile (binary, theme, font, env). Multiple sessions across workspaces, color overrides per tab, port-forward info popover."
            />
            <Feature
              icon={<ShieldCheck className="h-4 w-4" />}
              title="Known hosts editor"
              body="Line-numbered editor with Go-to-line and atomic save (0600 perms). Useful when OpenSSH refuses a stale host key and you need to inspect the file directly."
            />
            <Feature
              icon={<Wrench className="h-4 w-4" />}
              title="Network tools"
              body="Port listener, TCP probe, cURL tester, local-listening-ports inspector, WebSocket tester, key fingerprinter, DNS lookup — built specifically to verify both ends of an SSH LocalForward / RemoteForward."
            />
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Ownership boundary
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              The app only writes to <code className="rounded bg-muted px-1 py-0.5 text-xs">~/.ssh/config.d/&lt;workspace&gt;/</code>{' '}
              and <code className="rounded bg-muted px-1 py-0.5 text-xs">~/.ssh/ssh-studio.json</code>.
              Your real <code className="rounded bg-muted px-1 py-0.5 text-xs">~/.ssh/config</code> is
              touched in exactly one place: an <code>Include config.d/*/*.sshconfig</code> directive
              is appended on first run so OpenSSH actually picks up the workspace files. Beyond that
              we never edit the main config (except via the explicit migration wizard you trigger
              from the Dashboard, which always backs up first).
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tray behaviour
            </h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Closing the main window with the OS chrome tucks the app into the system tray
              instead of quitting — your active terminals keep running. Double-click the tray
              icon to bring the window back; right-click for the menu, which lists every active
              SSH session and lets you close them individually. Quit is the only path to a real
              process exit.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}

interface FeatureProps {
  icon: React.ReactNode
  title: string
  body: string
}
function Feature({ icon, title, body }: FeatureProps) {
  return (
    <div className="flex gap-3 rounded-lg border bg-card/40 p-4">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="space-y-1">
        <h4 className="text-sm font-semibold">{title}</h4>
        <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </div>
  )
}
