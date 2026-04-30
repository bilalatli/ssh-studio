package wailsapi

import (
	"fmt"

	"ssh-studio/internal/terminalmgr"
	"ssh-studio/internal/termprofile"
)

// ===== Profiles =====

func (a *App) ListTerminalProfiles() ([]*termprofile.Profile, error) {
	if a.Profiles == nil {
		return nil, fmt.Errorf("profile store not initialized")
	}
	return a.Profiles.List(), nil
}

func (a *App) SaveTerminalProfile(p termprofile.Profile) (*termprofile.Profile, error) {
	if a.Profiles == nil {
		return nil, fmt.Errorf("profile store not initialized")
	}
	return a.Profiles.Save(p)
}

func (a *App) DeleteTerminalProfile(id string) error {
	if a.Profiles == nil {
		return fmt.Errorf("profile store not initialized")
	}
	return a.Profiles.Delete(id)
}

func (a *App) SetDefaultTerminalProfile(id string) error {
	if a.Profiles == nil {
		return fmt.Errorf("profile store not initialized")
	}
	return a.Profiles.SetDefault(id)
}

func (a *App) DetectAvailableShells() []termprofile.DetectedShell {
	return termprofile.DetectAvailable()
}

// PresetTerminalThemes exposes the built-in palettes so the frontend can
// render them in the theme picker without duplicating their definitions.
func (a *App) PresetTerminalThemes() []termprofile.Theme {
	return termprofile.PresetThemes
}

// ===== Sessions =====

type OpenTerminalRequest struct {
	ProfileID string                 `json:"profileId"`
	SSH       *terminalmgr.SshTarget `json:"ssh,omitempty"`
}

func (a *App) OpenTerminal(req OpenTerminalRequest) (terminalmgr.SessionInfo, error) {
	if a.Terminals == nil {
		return terminalmgr.SessionInfo{}, fmt.Errorf("terminal manager not initialized")
	}
	if a.Profiles == nil {
		return terminalmgr.SessionInfo{}, fmt.Errorf("profile store not initialized")
	}

	var profile *termprofile.Profile
	var err error
	if req.ProfileID == "" {
		profile, err = a.Profiles.Default()
	} else {
		profile, err = a.Profiles.Get(req.ProfileID)
	}
	if err != nil {
		return terminalmgr.SessionInfo{}, err
	}
	return a.Terminals.Start(*profile, req.SSH)
}

func (a *App) WriteToTerminal(id, data string) error {
	if a.Terminals == nil {
		return fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.Write(id, data)
}

func (a *App) ResizeTerminal(id string, cols, rows int) error {
	if a.Terminals == nil {
		return fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.Resize(id, cols, rows)
}

func (a *App) CloseTerminal(id string) error {
	if a.Terminals == nil {
		return fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.Kill(id)
}

func (a *App) RenameTerminal(id, title string) error {
	if a.Terminals == nil {
		return fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.Rename(id, title)
}

func (a *App) SetTerminalTheme(id string, theme *termprofile.Theme) error {
	if a.Terminals == nil {
		return fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.SetThemeOverride(id, theme)
}

func (a *App) ListTerminalSessions() ([]terminalmgr.SessionInfo, error) {
	if a.Terminals == nil {
		return nil, fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.List(), nil
}

func (a *App) GetTerminalSession(id string) (terminalmgr.SessionInfo, error) {
	if a.Terminals == nil {
		return terminalmgr.SessionInfo{}, fmt.Errorf("terminal manager not initialized")
	}
	return a.Terminals.Get(id)
}
