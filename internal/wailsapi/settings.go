package wailsapi

type AppConfigDTO struct {
	ConfigDir     string `json:"configDir"`
	ConfigFile    string `json:"configFile"`
	IncludeInMain bool   `json:"includeInMain"`
	WindowWidth   int    `json:"windowWidth"`
	WindowHeight  int    `json:"windowHeight"`
	SSHDir        string `json:"sshDir"`
}

func (a *App) GetAppConfig() AppConfigDTO {
	return AppConfigDTO{
		ConfigDir:     a.Cfg.ConfigDir,
		ConfigFile:    a.Cfg.Path(),
		IncludeInMain: a.Cfg.IncludeInMain,
		WindowWidth:   a.Cfg.WindowWidth,
		WindowHeight:  a.Cfg.WindowHeight,
		SSHDir:        a.SSHDir,
	}
}

// SetIncludeInMain toggles the "include workspaces from ~/.ssh/config" preference.
// The actual include directive is managed elsewhere; this only stores the flag.
func (a *App) SetIncludeInMain(enabled bool) error {
	a.Cfg.IncludeInMain = enabled
	return a.Cfg.Save()
}
