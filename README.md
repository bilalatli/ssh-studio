# SSH Studio

A workspace-organized desktop client for SSH configurations, identity keys, host-key trust, embedded terminals, and the network-diagnostic toys you need when something refuses to forward the way it should.

Built with [Wails v2](https://wails.io) (Go) + React + TypeScript + Tailwind + shadcn/ui. Cross-platform — Windows, Linux, macOS — with a system tray, single-instance enforcement, and PTY-backed terminals on every platform.

---

## Highlights

- **Workspaces.** Each workspace owns its own `.sshconfig` file and `keys/` directory under `~/.ssh/config.d/<workspace>/`. Hosts in non-default workspaces are auto-prefixed (`prod.web`, `lab.gateway`) so aliases stay namespaced. The `default` workspace mirrors your existing `~/.ssh/config` and writes patterns as-is.
- **Native key generation.** `ed25519`, RSA, ECDSA — generated in-process with `golang.org/x/crypto/ssh`. No `ssh-keygen` binary required.
- **Order-preserving SSH config parser.** Round-trips multi-value directives (`IdentityFile`, `LocalForward`, `RemoteForward`, `DynamicForward`), `Match` blocks, comments, and unknown directives.
- **Embedded terminals.** Open any host as a real PTY-backed tab (ConPTY on Windows, native pty on Unix). Profiles mirror Windows Terminal fields — name, command line, starting directory, icon, env, theme, font. Multiple sessions across workspaces, per-tab theme overrides, port-forward info popover, rename via double-click or right-click context menu.
- **Test Connection.** Bottom-left button on the host form runs a real SSH handshake (loads the configured `IdentityFile`, dials the target, reports server version + latency) before you save. Catches misconfigured `User` / `Port` / key paths.
- **Known hosts editor.** Line-numbered editor with go-to-line, line/column readout, and atomic save (`0600` perms — OpenSSH refuses looser).
- **Network tools.** Port Listener, TCP Probe, cURL Tester, Local Listening Ports (with owning process), WebSocket Tester, Key Fingerprint, DNS Lookup. Built specifically to verify both ends of a `LocalForward` / `RemoteForward`.
- **Dashboard.** Workspace / host / key counters; health checks for the `Include` directive; drift detection for hosts living outside the workspace tree, with a one-click migration wizard that backs up `~/.ssh` first.
- **System tray.** Closing the window hides to tray instead of quitting; active SSH sessions stay alive. Tray menu lists every running session with click-to-close. Double-click the tray icon to show the window; right-click for the menu; *Quit* is the only path to a real exit.
- **Single instance.** Launching the executable twice raises the existing window instead of starting a second process.

---

## Project layout

```
.
├── main.go                          Wails bootstrap, embed assets, lifecycle hooks
├── wails.json                       Wails build / dev configuration
├── go.mod                           Go module — Wails v2 + golang.org/x/crypto + go-pty + gopsutil + gorilla/ws + energye/systray
├── build/                           Wails-managed build assets (icons, manifest, plists)
│   ├── appicon.png
│   ├── windows/
│   └── darwin/
├── scripts/                         Per-platform `wails build` wrappers
│   ├── build-windows-x64.sh
│   ├── build-linux-x64.sh
│   ├── build-darwin-amd64.sh
│   ├── build-darwin-arm64.sh
│   └── build-all.sh
├── internal/
│   ├── appconfig/                   ~/.ssh/ssh-studio.json — preferences (window size, etc.)
│   ├── backup/                      Zip backup / restore of ~/.ssh
│   ├── config/                      Order-preserving SSH config parser & serializer
│   ├── keygen/                      Native ed25519 / RSA / ECDSA generation
│   ├── nettools/                    Port Listener, TCP Probe, HTTP runner, local ports, WS, fingerprint, DNS
│   ├── sshimport/                   First-run import of ~/.ssh into the default workspace + Include directive helpers
│   ├── sshscan/                     Dashboard scan + drift detection + migration apply
│   ├── terminalmgr/                 PTY session manager (go-pty) + Wails event fan-out
│   ├── termprofile/                 Terminal profile JSON store + auto-detect (PowerShell, cmd, git-bash, …)
│   ├── tray/                        energye/systray integration, menu rebuild on right-click
│   ├── wailsapi/                    Bind layer — App struct + DTO methods exposed to TS
│   └── workspace/                   Workspace CRUD, naming rules, prefix logic
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── components.json              shadcn/ui (style: new-york, baseColor: zinc)
    └── src/
        ├── App.tsx                  ThemeProvider + ErrorBoundary + EnsureKeysDirProvider + AppShell
        ├── main.tsx
        ├── style.css                Tailwind directives + CSS variables (sidebar tokens included)
        ├── components/
        │   ├── layout/              AppShell, Sidebar, ErrorBoundary
        │   ├── views/               Dashboard, Workspace, Connections, KnownHosts, About, Settings, Welcome, …
        │   ├── views/tools/         7 network-diagnostic views
        │   ├── terminal/            xterm.js wrapper, session tab, SSH info dialog
        │   ├── dialogs/             Host form, keygen, backup, ensure-keys-dir, new workspace
        │   └── ui/                  shadcn primitives
        ├── store/                   Zustand stores: app, terminal, profile, tools
        ├── hooks/                   useWindowPersist, useTerminalShortcuts, useEnsureKeysDir
        └── lib/                     Wails bindings re-export, validators, error formatter
```

---

## Runtime layout

The application owns precisely two paths under your home directory:

```
~/.ssh/
├── ssh-studio.json                 App preferences
├── terminal-profiles.json           Terminal profile registry
├── config                           Your real SSH config — touched only to add `Include config.d/*/*.sshconfig`
└── config.d/
    ├── default/
    │   ├── default.sshconfig        Default workspace (mirrors patterns as-is)
    │   └── keys/
    └── <workspace>/
        ├── <workspace>.sshconfig    Auto-prefixed patterns: `<workspace>.<suffix>`
        └── keys/
```

Backups go to `~/.ssh/ssh_backup_<timestamp>.zip` (manual via *Tools → Backup & Restore*) or `~/.ssh/ssh_backup_pre-migrate_<timestamp>.zip` (automatic, before the dashboard migration wizard makes any change).

> **Ownership boundary.** The app never modifies anything outside `~/.ssh/config.d/<workspace>/`, `~/.ssh/ssh-studio.json`, and `~/.ssh/terminal-profiles.json`. The only edit it makes to `~/.ssh/config` is ensuring `Include config.d/*/*.sshconfig` sits as the **first directive** of the file (existing `Include` lines pointing at the workspace tree are pulled up to the top; nothing else is touched), and that operation is idempotent. The migration wizard is the one exception — it can rewrite `~/.ssh/config` to strip migrated `Host` blocks, and it always takes a full backup first.

> **Why the Include directive must be first.** OpenSSH applies the *first* match per directive top-down. If `Host *` (or any other matcher) appears before the `Include`, its options win over the workspace's per-host options. Putting `Include` at the top makes workspace files authoritative. The `Include` directive must also live **only** in `~/.ssh/config` — never inside a workspace `.sshconfig`, since workspace files are themselves loaded by that line and a nested Include trips OpenSSH's recursive-include error.

---

## Prerequisites

| Target  | Required toolchain                                                        |
| ------- | ------------------------------------------------------------------------- |
| All     | [Go 1.23+](https://go.dev/dl/), [Node.js 20+](https://nodejs.org/) (npm), [Wails CLI v2.12+](https://wails.io/docs/gettingstarted/installation) |
| Windows | WebView2 runtime (preinstalled on Windows 11; bundled on first build via `-webview2 embed`). ConPTY requires Windows 10 1809 or later. |
| Linux   | `gcc`, `pkg-config`, `libgtk-3-dev`, `libwebkit2gtk-4.1-dev` (or 4.0 on older distros) |
| macOS   | Xcode Command Line Tools                                                  |

Wails cannot reliably cross-compile its native UI bindings — build each target on its own host OS, or use `wails-cross` with Docker.

---

## Build

```bash
# Native build for the current host
bash scripts/build-all.sh

# Or pick a target explicitly
bash scripts/build-windows-x64.sh
bash scripts/build-linux-x64.sh
bash scripts/build-darwin-amd64.sh
bash scripts/build-darwin-arm64.sh
```

The Wails CLI compiles `frontend/` (Vite production build), generates TypeScript bindings under `frontend/wailsjs/`, links the Go binary, and drops the result in `build/bin/`. The script wrappers then copy the artifact into `dist/<platform>/` for downstream packaging.

To run the production binary directly:

```
build/bin/ssh-studio.exe               # Windows
build/bin/ssh-studio                   # Linux
build/bin/SSH\ Studio.app/             # macOS .app bundle
```

---

## Development

```bash
wails dev
```

`wails dev` runs Vite in HMR mode and rebuilds the Go binary on changes. TypeScript bindings under `frontend/wailsjs/go/` are regenerated automatically every time you add or rename a method on the `App` struct.

Frontend-only iteration:

```bash
cd frontend
npm install
npm run dev          # Vite dev server (Wails-bound calls return mocks)
npm run lint         # tsc --noEmit
```

Go side:

```bash
go vet ./...
go test ./...
go build ./...
```

After adding a method on `internal/wailsapi/App`, regenerate bindings without a full build:

```bash
wails generate module
```

---

## Quick start

1. Launch the app.
2. The first run imports any hosts from your existing `~/.ssh/config` and `~/.ssh/config.d/*` into the `default` workspace, and ensures `Include config.d/*/*.sshconfig` is the **first directive** of your `~/.ssh/config` so OpenSSH continues to see those entries — and so workspace per-host options take precedence over later globals such as `Host *`.
3. Pick the `default` workspace (or create a new one) from the sidebar.
4. **Hosts** tab: *Add host* to create entries. The form is split into Connection / Auth / Forwarding / Advanced / Custom; the *Test Connection* button at the bottom-left runs a real SSH handshake against the host before save.
5. **SSH Keys** tab: *Generate key* for native key creation.
6. Click the green **Open in terminal** icon next to any row to spawn a PTY-backed SSH session — managed in the **Connections** sidebar item.
7. Use **Tools** to verify forwards: `Port Listener` to confirm a `RemoteForward` actually arrives, `TCP Probe` to ping a `LocalForward`, `cURL Tester` for HTTP services on the other side.
8. The window's close button tucks the app into the system tray; quit from the tray menu when you're done.

---

## Keyboard shortcuts

| Shortcut             | Action                                  |
| -------------------- | --------------------------------------- |
| `Ctrl+T`             | New terminal tab (default profile)      |
| `Ctrl+W`             | Close active terminal tab               |
| `Ctrl+Tab`           | Next terminal tab                       |
| `Ctrl+Shift+Tab`     | Previous terminal tab                   |
| `Ctrl+S`             | Save (in known-hosts editor)            |
| `Ctrl+G`             | Go to line (in known-hosts editor)      |
| Double-click tray    | Show window                             |

Keyboard handlers run in the capture phase so they take precedence over WebView2's default browser shortcuts.

---

## Configuration files

| Path                                 | Owner          | Purpose                                                  |
| ------------------------------------ | -------------- | -------------------------------------------------------- |
| `~/.ssh/ssh-studio.json`            | the app        | Window size, initialised flag, workspace dir override    |
| `~/.ssh/terminal-profiles.json`      | the app        | Terminal profile registry (auto-seeded on first run)     |
| `~/.ssh/config`                      | you            | Your globals; the app only ensures `Include config.d/*/*.sshconfig` is the first directive |
| `~/.ssh/config.d/<workspace>/`       | the app        | Workspace `.sshconfig` + `keys/` directory               |
| `~/.ssh/known_hosts`                 | OpenSSH        | Edited via the in-app editor; saved atomically with `0600` |

---

## Troubleshooting

- **OpenSSH refuses to use a workspace host.** Check *Dashboard → Health checks*. If the *Include* directive shows red, click *Add directive* — the app will append it to `~/.ssh/config` for you.
- **Terminal hangs on connect.** The Test Connection button on the host form runs the same SSH handshake the embedded terminal does — use it to surface key / user / port issues without a UI roundtrip.
- **Port already in use.** Open *Tools → Local Listening Ports* and filter by the port number to identify the owning process.
- **Tray icon stays after Quit on Windows.** The app force-exits 2s after `Quit` even if a goroutine is stuck; if the icon persists, hover over it — Windows usually sweeps stale icons after the cursor passes through.

---

## Acknowledgments

This project leans on a few excellent libraries:

- [Wails v2](https://wails.io) for the desktop shell.
- [xterm.js](https://xtermjs.org) for the terminal renderer.
- [go-pty](https://github.com/aymanbagabas/go-pty) for portable ConPTY / pty handling.
- [shadcn/ui](https://ui.shadcn.com) for the component layer on top of Tailwind.
- [gopsutil](https://github.com/shirou/gopsutil) for cross-platform process introspection.
- [energye/systray](https://github.com/energye/systray) for the click-aware tray.

---

## License

Released under the MIT License. See [`LICENSE`](./LICENSE) for the full text.
