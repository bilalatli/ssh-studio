// Package terminalmgr owns the live PTY sessions that back the Connections
// view. Each Session wraps a go-pty handle, the profile that spawned it, and
// optional SSH metadata (workspace + host pattern + parsed forwards) that the
// frontend uses for the per-tab info popover. Output is fanned out to the
// Wails frontend via per-session events ("terminal:data:<id>",
// "terminal:exit:<id>"); input flows back through the Manager via Write.
package terminalmgr

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/aymanbagabas/go-pty"
	"github.com/google/uuid"

	"ssh-studio/internal/config"
	"ssh-studio/internal/termprofile"
	"ssh-studio/internal/workspace"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// SshTarget identifies an SSH host to launch via "Open in terminal".
type SshTarget struct {
	Workspace   string `json:"workspace"`
	HostPattern string `json:"hostPattern"`
}

// SshSessionInfo is the parsed view of a host config. The frontend renders
// this in the per-tab info popover; the backend caches it on the Session at
// start time so the info stays accurate even if the host config changes mid
// session.
type SshSessionInfo struct {
	Workspace      string   `json:"workspace,omitempty"`
	HostPattern    string   `json:"hostPattern,omitempty"`
	User           string   `json:"user,omitempty"`
	HostName       string   `json:"hostName,omitempty"`
	Port           string   `json:"port,omitempty"`
	IdentityFile   []string `json:"identityFile,omitempty"`
	LocalForward   []string `json:"localForward,omitempty"`
	RemoteForward  []string `json:"remoteForward,omitempty"`
	DynamicForward []string `json:"dynamicForward,omitempty"`
	ProxyJump      string   `json:"proxyJump,omitempty"`
	ProxyCommand   string   `json:"proxyCommand,omitempty"`
}

// SessionInfo is the snapshot returned to the frontend when listing or
// describing sessions.
type SessionInfo struct {
	ID            string              `json:"id"`
	Title         string              `json:"title"`
	ProfileID     string              `json:"profileId"`
	ProfileName   string              `json:"profileName"`
	StartedAt     time.Time           `json:"startedAt"`
	Exited        bool                `json:"exited"`
	ExitCode      int                 `json:"exitCode"`
	ThemeOverride *termprofile.Theme  `json:"themeOverride,omitempty"`
	Profile       termprofile.Profile `json:"profile"`
	SSH           *SshSessionInfo     `json:"ssh,omitempty"`
}

// Session is a single PTY-backed shell.
type Session struct {
	id      string
	profile termprofile.Profile
	pty     pty.Pty
	cmd     *pty.Cmd
	started time.Time

	// closed is checked before Process.Kill / pty.Close so the underlying
	// go-pty/conPty resources are released exactly once. The library's
	// Close() is *not* idempotent on Windows: ClosePseudoConsole runs every
	// time it is called and a stale handle there can invalidate an
	// unrelated kernel object, taking the whole process down. Both Kill()
	// and waitExit need to close the PTY in the same code path, so this
	// flag is the single source of truth.
	closed atomic.Bool

	mu            sync.Mutex
	title         string
	themeOverride *termprofile.Theme
	exited        bool
	exitCode      int
	ssh           *SshSessionInfo
}

// teardown kills the child process and releases the PTY at most once. Safe to
// call from any goroutine; concurrent callers race on the CAS and only the
// winner performs the work.
func (s *Session) teardown() {
	if !s.closed.CompareAndSwap(false, true) {
		return
	}
	defer func() {
		if r := recover(); r != nil {
			log.Printf("terminalmgr: panic during session teardown: %v", r)
		}
	}()
	if s.cmd != nil && s.cmd.Process != nil {
		_ = s.cmd.Process.Kill()
	}
	if s.pty != nil {
		_ = s.pty.Close()
	}
}

// Manager holds all live sessions and the Wails context used to emit events.
type Manager struct {
	wsMgr *workspace.Manager

	mu       sync.RWMutex
	sessions map[string]*Session
	ctx      context.Context
	onChange func([]SessionInfo)
}

func NewManager(wsMgr *workspace.Manager) *Manager {
	return &Manager{
		wsMgr:    wsMgr,
		sessions: map[string]*Session{},
	}
}

// SetOnChange installs a callback fired after every add / remove / exit so
// observers (e.g. the system tray) can refresh derived state. The callback
// runs on the goroutine that triggered the change — keep it cheap.
func (m *Manager) SetOnChange(cb func([]SessionInfo)) {
	m.mu.Lock()
	m.onChange = cb
	m.mu.Unlock()
	m.notifyChange()
}

func (m *Manager) notifyChange() {
	m.mu.RLock()
	cb := m.onChange
	list := make([]SessionInfo, 0, len(m.sessions))
	for _, s := range m.sessions {
		list = append(list, m.snapshot(s))
	}
	m.mu.RUnlock()
	if cb != nil {
		cb(list)
	}
}

// SetContext stores the Wails runtime context so emit calls have a channel.
// Called from the App's OnStartup hook.
func (m *Manager) SetContext(ctx context.Context) {
	m.mu.Lock()
	m.ctx = ctx
	m.mu.Unlock()
}

// Start spawns a new shell process for the profile, optionally targeting an
// SSH host. The returned SessionInfo carries everything the frontend needs to
// render the new tab.
func (m *Manager) Start(profile termprofile.Profile, target *SshTarget) (SessionInfo, error) {
	if profile.CommandLine == "" {
		return SessionInfo{}, fmt.Errorf("profile has no command line")
	}

	binary, args, err := splitCommandLine(profile.CommandLine)
	if err != nil {
		return SessionInfo{}, err
	}

	var sshInfo *SshSessionInfo
	if target != nil && target.HostPattern != "" {
		args, err = applySSHTemplate(profile.ShellType, binary, args, target.HostPattern)
		if err != nil {
			return SessionInfo{}, err
		}
		sshInfo = m.buildSSHInfo(target)
	}

	cwd := expandEnv(profile.StartingDirectory)
	if cwd == "" {
		if home, err := os.UserHomeDir(); err == nil {
			cwd = home
		}
	}

	env := os.Environ()
	for k, v := range profile.Env {
		env = append(env, k+"="+expandEnv(v))
	}

	ptmx, err := pty.New()
	if err != nil {
		return SessionInfo{}, fmt.Errorf("create pty: %w", err)
	}

	cmd := ptmx.Command(binary, args...)
	cmd.Env = env
	cmd.Dir = cwd
	if err := cmd.Start(); err != nil {
		_ = ptmx.Close()
		return SessionInfo{}, fmt.Errorf("start shell: %w", err)
	}

	sess := &Session{
		id:      uuid.NewString(),
		profile: profile,
		pty:     ptmx,
		cmd:     cmd,
		started: time.Now().UTC(),
		title:   defaultTitle(profile, target),
		ssh:     sshInfo,
	}

	m.mu.Lock()
	m.sessions[sess.id] = sess
	m.mu.Unlock()

	go m.pumpOutput(sess)
	go m.waitExit(sess)

	snap := m.snapshot(sess)
	m.notifyChange()
	return snap, nil
}

func (m *Manager) pumpOutput(s *Session) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("terminalmgr: pumpOutput panic for %s: %v", s.id, r)
		}
	}()
	buf := make([]byte, 8192)
	for {
		n, err := s.pty.Read(buf)
		if n > 0 {
			m.emit("terminal:data:"+s.id, string(buf[:n]))
		}
		if err != nil {
			if !errors.Is(err, io.EOF) && !errors.Is(err, os.ErrClosed) && !s.closed.Load() {
				m.emit("terminal:data:"+s.id, "\r\n[read error: "+err.Error()+"]\r\n")
			}
			return
		}
	}
}

func (m *Manager) waitExit(s *Session) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("terminalmgr: waitExit panic for %s: %v", s.id, r)
		}
	}()
	err := s.cmd.Wait()
	code := 0
	if err != nil {
		if exitErr, ok := err.(interface{ ExitCode() int }); ok {
			code = exitErr.ExitCode()
		} else {
			code = 1
		}
	}
	s.mu.Lock()
	s.exited = true
	s.exitCode = code
	s.mu.Unlock()
	// Idempotent — Kill() may have already torn the PTY down. Calling
	// pty.Close() a second time directly would re-issue ClosePseudoConsole
	// on a stale handle and crash the process.
	s.teardown()
	m.emit("terminal:exit:"+s.id, code)
	m.notifyChange()
}

func (m *Manager) emit(event string, payload any) {
	m.mu.RLock()
	ctx := m.ctx
	m.mu.RUnlock()
	if ctx == nil {
		return
	}
	wruntime.EventsEmit(ctx, event, payload)
}

// Write forwards stdin bytes to the session's PTY.
func (m *Manager) Write(id string, data string) error {
	s, err := m.get(id)
	if err != nil {
		return err
	}
	_, err = s.pty.Write([]byte(data))
	return err
}

// Resize tells the PTY to redraw at the new dimensions. cols/rows must be > 0.
func (m *Manager) Resize(id string, cols, rows int) error {
	if cols <= 0 || rows <= 0 {
		return fmt.Errorf("invalid size %dx%d", cols, rows)
	}
	s, err := m.get(id)
	if err != nil {
		return err
	}
	return s.pty.Resize(cols, rows)
}

// Kill terminates the session's process and removes it from the registry.
// Calling Kill on the same id more than once is a no-op (waitExit runs the
// same teardown path on its own when the child exits).
func (m *Manager) Kill(id string) error {
	m.mu.Lock()
	s, ok := m.sessions[id]
	if !ok {
		m.mu.Unlock()
		return fmt.Errorf("session not found: %s", id)
	}
	delete(m.sessions, id)
	m.mu.Unlock()
	s.teardown()
	m.notifyChange()
	return nil
}

// KillAll terminates every active session. Called on app shutdown.
func (m *Manager) KillAll() {
	m.mu.Lock()
	ids := make([]string, 0, len(m.sessions))
	for id := range m.sessions {
		ids = append(ids, id)
	}
	m.mu.Unlock()
	for _, id := range ids {
		_ = m.Kill(id)
	}
}

// Rename changes the title shown on the tab.
func (m *Manager) Rename(id, title string) error {
	s, err := m.get(id)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.title = title
	s.mu.Unlock()
	return nil
}

// SetThemeOverride installs a per-tab theme. Pass nil to clear the override
// and fall back to the profile's theme.
func (m *Manager) SetThemeOverride(id string, theme *termprofile.Theme) error {
	s, err := m.get(id)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.themeOverride = theme
	s.mu.Unlock()
	return nil
}

// List returns a snapshot of all current sessions, preserving insertion order
// is not guaranteed since the map is unordered — sort by StartedAt for
// deterministic UI.
func (m *Manager) List() []SessionInfo {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]SessionInfo, 0, len(m.sessions))
	for _, s := range m.sessions {
		out = append(out, m.snapshot(s))
	}
	return out
}

func (m *Manager) Get(id string) (SessionInfo, error) {
	s, err := m.get(id)
	if err != nil {
		return SessionInfo{}, err
	}
	return m.snapshot(s), nil
}

func (m *Manager) get(id string) (*Session, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	s, ok := m.sessions[id]
	if !ok {
		return nil, fmt.Errorf("session not found: %s", id)
	}
	return s, nil
}

func (m *Manager) snapshot(s *Session) SessionInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	info := SessionInfo{
		ID:            s.id,
		Title:         s.title,
		ProfileID:     s.profile.ID,
		ProfileName:   s.profile.Name,
		StartedAt:     s.started,
		Exited:        s.exited,
		ExitCode:      s.exitCode,
		ThemeOverride: s.themeOverride,
		Profile:       s.profile,
		SSH:           s.ssh,
	}
	return info
}

func (m *Manager) buildSSHInfo(target *SshTarget) *SshSessionInfo {
	info := &SshSessionInfo{Workspace: target.Workspace, HostPattern: target.HostPattern}
	if m.wsMgr == nil || target.Workspace == "" {
		return info
	}
	cfg, err := m.wsMgr.LoadConfig(target.Workspace)
	if err != nil {
		return info
	}
	host := findHost(cfg, target.HostPattern)
	if host == nil {
		return info
	}
	info.User = host.Get("User")
	info.HostName = host.Get("HostName")
	if info.HostName == "" {
		info.HostName = host.Get("Hostname")
	}
	info.Port = host.Get("Port")
	info.IdentityFile = host.GetAll("IdentityFile")
	info.LocalForward = host.GetAll("LocalForward")
	info.RemoteForward = host.GetAll("RemoteForward")
	info.DynamicForward = host.GetAll("DynamicForward")
	info.ProxyJump = host.Get("ProxyJump")
	info.ProxyCommand = host.Get("ProxyCommand")
	return info
}

func findHost(cfg *config.Config, pattern string) *config.Host {
	for _, h := range cfg.Hosts {
		for _, p := range h.Patterns {
			if p == pattern {
				return h
			}
		}
	}
	return nil
}

func defaultTitle(p termprofile.Profile, target *SshTarget) string {
	if target != nil && target.HostPattern != "" {
		return target.HostPattern
	}
	if p.TabTitle != "" {
		return p.TabTitle
	}
	return p.Name
}

// applySSHTemplate replaces the profile's args with a shell-specific invocation
// that runs `ssh <pattern>` and then drops back to an interactive shell so the
// user can keep working in the tab after disconnect.
func applySSHTemplate(shell termprofile.ShellType, binary string, _ []string, pattern string) ([]string, error) {
	safePattern := sanitizePattern(pattern)
	switch shell {
	case termprofile.ShellBash, termprofile.ShellSh, termprofile.ShellZsh:
		shellName := filepath.Base(binary)
		return []string{"-c", fmt.Sprintf("ssh %s; exec %s -i", safePattern, shellName)}, nil
	case termprofile.ShellPowerShell, termprofile.ShellPwsh:
		return []string{"-NoExit", "-Command", "ssh " + safePattern}, nil
	case termprofile.ShellCmd:
		return []string{"/K", "ssh " + safePattern}, nil
	case termprofile.ShellWSL:
		return []string{"--", "bash", "-c", fmt.Sprintf("ssh %s; exec bash -i", safePattern)}, nil
	case termprofile.ShellCustom, "":
		// Spawn the binary verbatim (no extra args) and rely on the caller to
		// type the ssh command. Better than risking malformed args for an
		// unknown shell.
		return nil, nil
	default:
		return nil, fmt.Errorf("unsupported shell type for SSH launch: %s", shell)
	}
}

var patternSafe = regexp.MustCompile(`^[A-Za-z0-9._\-@*?]+$`)

func sanitizePattern(p string) string {
	if patternSafe.MatchString(p) {
		return p
	}
	// Quote with single quotes for POSIX, escaping embedded singles. CMD and
	// PowerShell accept double-quoted SSH aliases too — pattern aliases are
	// typically simple, so double-quote as a fallback for non-POSIX templates.
	return `"` + strings.ReplaceAll(p, `"`, `""`) + `"`
}

var (
	envBraceRe   = regexp.MustCompile(`\$\{([A-Za-z_][A-Za-z0-9_]*)\}`)
	envPercentRe = regexp.MustCompile(`%([A-Za-z0-9_]+)%`)
)

// expandEnv resolves $VAR / ${VAR} (POSIX) and %VAR% (Windows) inside a string
// using the current process environment.
func expandEnv(s string) string {
	if s == "" {
		return s
	}
	s = os.ExpandEnv(s)
	s = envBraceRe.ReplaceAllStringFunc(s, func(m string) string {
		name := envBraceRe.FindStringSubmatch(m)[1]
		if v, ok := os.LookupEnv(name); ok {
			return v
		}
		return m
	})
	s = envPercentRe.ReplaceAllStringFunc(s, func(m string) string {
		name := envPercentRe.FindStringSubmatch(m)[1]
		if v, ok := os.LookupEnv(name); ok {
			return v
		}
		return m
	})
	return s
}

// splitCommandLine breaks a Windows-Terminal-style command line into a binary
// path and a slice of args. Recognises double-quoted segments so paths with
// spaces survive intact ("C:\Program Files\Git\bin\bash.exe" -i -l).
func splitCommandLine(line string) (string, []string, error) {
	line = expandEnv(strings.TrimSpace(line))
	if line == "" {
		return "", nil, fmt.Errorf("empty command line")
	}
	tokens, err := tokenize(line)
	if err != nil {
		return "", nil, err
	}
	if len(tokens) == 0 {
		return "", nil, fmt.Errorf("could not parse command line")
	}
	return tokens[0], tokens[1:], nil
}

func tokenize(line string) ([]string, error) {
	var out []string
	var cur strings.Builder
	inQuote := false
	for i := 0; i < len(line); i++ {
		c := line[i]
		switch {
		case c == '"':
			inQuote = !inQuote
		case c == ' ' && !inQuote:
			if cur.Len() > 0 {
				out = append(out, cur.String())
				cur.Reset()
			}
		default:
			cur.WriteByte(c)
		}
	}
	if inQuote {
		return nil, fmt.Errorf("unterminated quoted string in command line")
	}
	if cur.Len() > 0 {
		out = append(out, cur.String())
	}
	return out, nil
}
