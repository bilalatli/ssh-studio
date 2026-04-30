package main

import (
	"context"
	"embed"
	"fmt"
	"os"
	"path/filepath"
	goruntime "runtime"
	"sync/atomic"
	"time"

	"ssh-studio/internal/appconfig"
	"ssh-studio/internal/backup"
	"ssh-studio/internal/keygen"
	"ssh-studio/internal/nettools"
	"ssh-studio/internal/sshimport"
	"ssh-studio/internal/terminalmgr"
	"ssh-studio/internal/termprofile"
	"ssh-studio/internal/tray"
	"ssh-studio/internal/wailsapi"
	"ssh-studio/internal/workspace"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/windows/icon.ico
var iconWindows []byte

//go:embed build/appicon.png
var iconUnix []byte

func trayIcon() []byte {
	if goruntime.GOOS == "windows" {
		return iconWindows
	}
	return iconUnix
}

// raiseWindow restores the main window from any state (hidden via tray /
// minimised / behind another window) and pulls it to the foreground. The
// brief AlwaysOnTop toggle is the standard cross-platform trick — Wails on
// Windows otherwise leaves the window in the background when WindowShow is
// called on an already-visible-but-buried window.
func raiseWindow(cp *context.Context) {
	if cp == nil {
		return
	}
	ctx := *cp
	wruntime.WindowShow(ctx)
	wruntime.WindowUnminimise(ctx)
	wruntime.WindowSetAlwaysOnTop(ctx, true)
	go func() {
		time.Sleep(80 * time.Millisecond)
		wruntime.WindowSetAlwaysOnTop(ctx, false)
	}()
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return fmt.Errorf("locate home directory: %w", err)
	}

	sshDir := filepath.Join(homeDir, ".ssh")
	if err := os.MkdirAll(sshDir, 0700); err != nil {
		return fmt.Errorf("create ~/.ssh: %w", err)
	}

	cfg, err := appconfig.Load(sshDir)
	if err != nil {
		return fmt.Errorf("load app config: %w", err)
	}

	if err := os.MkdirAll(cfg.ConfigDir, 0700); err != nil {
		return fmt.Errorf("create workspaces dir: %w", err)
	}

	if err := sshimport.EnsureIncludeDirective(sshDir); err != nil {
		fmt.Fprintf(os.Stderr, "warning: ensure ~/.ssh/config include: %v\n", err)
	}

	wsMgr := workspace.NewManager(cfg.ConfigDir)

	if !cfg.Initialized {
		existing, _ := wsMgr.ListWorkspaces()
		if len(existing) == 0 {
			if _, err := sshimport.ImportDefault(wsMgr, sshDir); err != nil {
				fmt.Fprintf(os.Stderr, "warning: default import failed: %v\n", err)
			}
		}
		cfg.Initialized = true
		if err := cfg.Save(); err != nil {
			fmt.Fprintf(os.Stderr, "warning: save app config: %v\n", err)
		}
	}

	profiles := termprofile.NewStore(sshDir)
	if err := profiles.Load(); err != nil {
		fmt.Fprintf(os.Stderr, "warning: load terminal profiles: %v\n", err)
	}
	if err := profiles.SeedIfEmpty(termprofile.DetectAvailable()); err != nil {
		fmt.Fprintf(os.Stderr, "warning: seed terminal profiles: %v\n", err)
	}

	terminals := terminalmgr.NewManager(wsMgr)
	netTools := nettools.NewManager()

	api := wailsapi.New(wsMgr, keygen.NewGenerator(), backup.NewManager(sshDir), cfg, sshDir, profiles, terminals, netTools)

	width := cfg.WindowWidth
	if width < 800 {
		width = 1100
	}
	height := cfg.WindowHeight
	if height < 600 {
		height = 720
	}

	var quitRequested atomic.Bool
	var startupCtx atomic.Pointer[context.Context]

	onStartup := func(ctx context.Context) {
		startupCtx.Store(&ctx)
		api.Startup(ctx)

		tray.Run(tray.Hooks{
			Title:  "SSH Studio",
			Icon:   trayIcon(),
			OnShow: func() { raiseWindow(startupCtx.Load()) },
			OnQuit: func() {
				quitRequested.Store(true)
				if cp := startupCtx.Load(); cp != nil {
					wruntime.Quit(*cp)
				}
				// Watchdog: if anything in the Wails / PTY / systray shutdown
				// chain blocks (waitExit goroutines, Win32 message drain),
				// force-exit so the user never ends up with a stale tray icon
				// they can't dismiss.
				go func() {
					time.Sleep(2 * time.Second)
					os.Exit(0)
				}()
			},
			OnCloseSession: func(id string) {
				_ = terminals.Kill(id)
			},
		})

		// Wire active-session changes to the tray menu so the user always sees
		// the latest list, and seed it with whatever was already running.
		terminals.SetOnChange(func(list []terminalmgr.SessionInfo) {
			summaries := make([]tray.SessionSummary, 0, len(list))
			for _, s := range list {
				summaries = append(summaries, tray.SessionSummary{ID: s.ID, Title: s.Title})
			}
			tray.UpdateSessions(summaries)
		})
	}
	onShutdown := func(ctx context.Context) {
		tray.Stop()
		api.Shutdown(ctx)
	}
	// Hide the window instead of closing the process when the user clicks the
	// OS close button. The tray "Quit" menu sets quitRequested to bypass this.
	onBeforeClose := func(ctx context.Context) bool {
		if quitRequested.Load() {
			return false
		}
		wruntime.WindowHide(ctx)
		return true
	}

	return wails.Run(&options.App{
		Title:            "SSH Studio",
		Width:            width,
		Height:           height,
		MinWidth:         900,
		MinHeight:        600,
		AssetServer:      &assetserver.Options{Assets: assets},
		BackgroundColour: &options.RGBA{R: 33, G: 36, B: 41, A: 1},
		OnStartup:        onStartup,
		OnShutdown:       onShutdown,
		OnBeforeClose:    onBeforeClose,
		Bind:             []interface{}{api},
		// Refuse to launch twice — the second .exe invocation hands its argv
		// to the existing instance via this callback (Wails handles the IPC
		// using the UniqueId as a system-wide handle name) and then exits.
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: "ssh-studio-1f5a4e7c-3d8b-4f2a-9e7d-2a8b1c5d3e4f",
			OnSecondInstanceLaunch: func(_ options.SecondInstanceData) {
				raiseWindow(startupCtx.Load())
			},
		},
		Windows: &windows.Options{
			WebviewIsTransparent: false,
			WindowIsTranslucent:  false,
		},
		Mac: &mac.Options{
			TitleBar:             mac.TitleBarHiddenInset(),
			WebviewIsTransparent: false,
			WindowIsTranslucent:  false,
		},
	})
}
