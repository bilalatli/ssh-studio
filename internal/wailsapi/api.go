// Package wailsapi exposes the application's domain operations to the
// Wails-bound frontend. All methods on App are reachable from TypeScript;
// keep the surface minimal and serializable.
package wailsapi

import (
	"context"

	"ssh-studio/internal/appconfig"
	"ssh-studio/internal/backup"
	"ssh-studio/internal/keygen"
	"ssh-studio/internal/nettools"
	"ssh-studio/internal/terminalmgr"
	"ssh-studio/internal/termprofile"
	"ssh-studio/internal/workspace"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	ctx context.Context

	WS        *workspace.Manager
	Keygen    *keygen.Generator
	Backup    *backup.Manager
	Cfg       *appconfig.Config
	SSHDir    string
	Profiles  *termprofile.Store
	Terminals *terminalmgr.Manager
	NetTools  *nettools.Manager
}

func New(
	ws *workspace.Manager,
	kg *keygen.Generator,
	bk *backup.Manager,
	cfg *appconfig.Config,
	sshDir string,
	profiles *termprofile.Store,
	terminals *terminalmgr.Manager,
	netTools *nettools.Manager,
) *App {
	return &App{
		WS: ws, Keygen: kg, Backup: bk, Cfg: cfg, SSHDir: sshDir,
		Profiles: profiles, Terminals: terminals, NetTools: netTools,
	}
}

func (a *App) Startup(ctx context.Context) {
	a.ctx = ctx
	if a.Terminals != nil {
		a.Terminals.SetContext(ctx)
	}
	if a.NetTools != nil {
		a.NetTools.SetContext(ctx)
	}
	if a.Cfg.WindowWidth >= 400 && a.Cfg.WindowHeight >= 300 {
		runtime.WindowSetSize(ctx, a.Cfg.WindowWidth, a.Cfg.WindowHeight)
	}
}

func (a *App) Shutdown(_ context.Context) {
	if a.Terminals != nil {
		a.Terminals.KillAll()
	}
	if a.NetTools != nil {
		a.NetTools.ShutdownAll()
	}
	w, h := runtime.WindowGetSize(a.ctx)
	if w >= 400 && h >= 300 {
		a.Cfg.WindowWidth = w
		a.Cfg.WindowHeight = h
		_ = a.Cfg.Save()
	}
}

// PersistWindowSize is called by the frontend (debounced) on resize so the
// last-known dimensions survive an unclean shutdown too.
func (a *App) PersistWindowSize(width, height int) {
	if width < 400 || height < 300 {
		return
	}
	a.Cfg.WindowWidth = width
	a.Cfg.WindowHeight = height
	_ = a.Cfg.Save()
}
