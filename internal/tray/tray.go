// Package tray installs a system-tray icon so the app can keep running with
// the main window hidden. The host application supplies callbacks for the
// three actions surfaced from the tray:
//   - OnShow         restores the main window (also bound to left double-click)
//   - OnQuit         performs the real exit (sets the quit flag in main.go)
//   - OnCloseSession terminates a single SSH/PTY session by ID
//
// Click routing matches the user's request: left single click is a no-op,
// left double click restores the window, right click pops the context menu.
// macOS is intentionally skipped — energye/systray needs the macOS main
// goroutine which Wails already owns.
package tray

import (
	"fmt"
	goruntime "runtime"
	"sync"

	"github.com/energye/systray"
)

type SessionSummary struct {
	ID    string
	Title string
}

type Hooks struct {
	Title          string
	Icon           []byte
	OnShow         func()
	OnQuit         func()
	OnCloseSession func(id string)
}

var (
	mu       sync.Mutex
	started  bool
	ready    bool
	cfg      Hooks
	sessions []SessionSummary
)

// Run starts the tray loop in a goroutine. Safe to call once at app boot;
// repeat calls just refresh the configured hooks.
func Run(h Hooks) {
	if goruntime.GOOS == "darwin" {
		return
	}
	mu.Lock()
	cfg = h
	first := !started
	started = true
	mu.Unlock()

	if first {
		go systray.Run(onReady, func() {})
	} else if isReady() {
		rebuildMenu()
	}
}

// Stop tears the tray down. Called from main on real quit. systray.Quit
// is dispatched in a goroutine because it can block waiting for the message
// loop to drain, and we don't want to stall the Wails shutdown chain — the
// OS reaps the remaining tray handle when the process exits.
func Stop() {
	if goruntime.GOOS == "darwin" {
		return
	}
	mu.Lock()
	wasStarted := started
	started = false
	ready = false
	mu.Unlock()
	if wasStarted {
		go systray.Quit()
	}
}

// UpdateSessions refreshes the cached session list. **Does not** touch any
// Win32 handles — those are owned by the systray goroutine and mutating them
// from another thread corrupts the menu state machine and crashes the process
// (this was the cause of the "closing a tab kills the app" bug). The list is
// stored under the lock and the next right-click rebuilds the menu from it on
// the systray thread.
func UpdateSessions(list []SessionSummary) {
	mu.Lock()
	sessions = append(sessions[:0], list...)
	mu.Unlock()
}

func isReady() bool {
	mu.Lock()
	defer mu.Unlock()
	return ready
}

func currentHooks() Hooks {
	mu.Lock()
	defer mu.Unlock()
	return cfg
}

func currentSessions() []SessionSummary {
	mu.Lock()
	defer mu.Unlock()
	out := make([]SessionSummary, len(sessions))
	copy(out, sessions)
	return out
}

func onReady() {
	h := currentHooks()
	if len(h.Icon) > 0 {
		systray.SetIcon(h.Icon)
	}
	if h.Title != "" {
		systray.SetTitle(h.Title)
		systray.SetTooltip(h.Title)
	}

	// Click routing — bound once at startup; ResetMenu does not clear these.
	systray.SetOnClick(func(_ systray.IMenu) {
		// Single left click is a no-op; users explicitly asked for double-click
		// + right-click as the only entrypoints.
	})
	systray.SetOnDClick(func(_ systray.IMenu) {
		fn := currentHooks().OnShow
		if fn != nil {
			fn()
		}
	})
	systray.SetOnRClick(func(menu systray.IMenu) {
		// This callback runs on the systray goroutine (Win32 message loop).
		// That is the *only* thread allowed to mutate the popup menu, so we
		// rebuild here with the freshest session list before showing it.
		rebuildMenu()
		_ = menu.ShowMenu()
	})

	mu.Lock()
	ready = true
	mu.Unlock()

	rebuildMenu()
}

func rebuildMenu() {
	h := currentHooks()
	list := currentSessions()

	systray.ResetMenu()

	header := systray.AddMenuItem(h.Title, "")
	header.Disable()
	systray.AddSeparator()

	mShow := systray.AddMenuItem("Show window", "Bring the main window back")
	mShow.Click(func() {
		if h.OnShow != nil {
			h.OnShow()
		}
	})
	systray.AddSeparator()

	if len(list) == 0 {
		empty := systray.AddMenuItem("No active connections", "")
		empty.Disable()
	} else {
		count := systray.AddMenuItem(fmt.Sprintf("Active connections (%d)", len(list)), "")
		count.Disable()
		for _, s := range list {
			id := s.ID
			title := s.Title
			label := "✕  " + title
			item := systray.AddMenuItem(label, "Click to close this session")
			item.Click(func() {
				if h.OnCloseSession != nil {
					h.OnCloseSession(id)
				}
			})
		}
	}
	systray.AddSeparator()

	mQuit := systray.AddMenuItem("Quit", "Exit the application")
	mQuit.Click(func() {
		if h.OnQuit != nil {
			h.OnQuit()
		}
	})
}
