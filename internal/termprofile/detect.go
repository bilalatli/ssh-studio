package termprofile

import (
	"os"
	"path/filepath"
	"runtime"
)

// DetectedShell is what the auto-detector returns. The store turns these into
// Profile records on first launch via SeedIfEmpty.
type DetectedShell struct {
	Name        string
	Path        string
	DefaultArgs string
	ShellType   ShellType
	Icon        string
}

// DetectAvailable scans the host for common shells and returns the ones that
// exist on disk / in PATH. It is intentionally conservative — only well-known
// installation paths and explicit PATH entries are checked.
func DetectAvailable() []DetectedShell {
	switch runtime.GOOS {
	case "windows":
		return detectWindows()
	case "darwin":
		return detectUnix("darwin")
	default:
		return detectUnix("linux")
	}
}

func detectWindows() []DetectedShell {
	var out []DetectedShell

	candidates := []DetectedShell{
		{Name: "PowerShell", Path: `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`, ShellType: ShellPowerShell, Icon: "🟦"},
		{Name: "PowerShell 7", Path: `C:\Program Files\PowerShell\7\pwsh.exe`, ShellType: ShellPwsh, Icon: "🔷"},
		{Name: "Command Prompt", Path: `C:\Windows\System32\cmd.exe`, ShellType: ShellCmd, Icon: "⬛"},
		{Name: "Git Bash", Path: `C:\Program Files\Git\bin\bash.exe`, DefaultArgs: " --login -i", ShellType: ShellBash, Icon: "🐧"},
		{Name: "Git Bash (x86)", Path: `C:\Program Files (x86)\Git\bin\bash.exe`, DefaultArgs: " --login -i", ShellType: ShellBash, Icon: "🐧"},
	}

	if home, err := os.UserHomeDir(); err == nil {
		candidates = append(candidates,
			DetectedShell{Name: "Git Bash (User)", Path: filepath.Join(home, "AppData", "Local", "Programs", "Git", "bin", "bash.exe"), DefaultArgs: " --login -i", ShellType: ShellBash, Icon: "🐧"},
			DetectedShell{Name: "PowerShell 7 (User)", Path: filepath.Join(home, "AppData", "Local", "Microsoft", "PowerShell", "7", "pwsh.exe"), ShellType: ShellPwsh, Icon: "🔷"},
		)
	}

	if wsl := `C:\Windows\System32\wsl.exe`; fileExists(wsl) {
		out = append(out, DetectedShell{Name: "WSL", Path: wsl, ShellType: ShellWSL, Icon: "🐧"})
	}

	seen := map[string]bool{}
	for _, c := range candidates {
		if !fileExists(c.Path) || seen[c.Path] {
			continue
		}
		seen[c.Path] = true
		out = append(out, c)
	}
	return out
}

func detectUnix(plat string) []DetectedShell {
	candidates := []DetectedShell{
		{Name: "bash", Path: "/bin/bash", DefaultArgs: " -i", ShellType: ShellBash, Icon: "🐚"},
		{Name: "zsh", Path: "/bin/zsh", DefaultArgs: " -i", ShellType: ShellZsh, Icon: "🐚"},
		{Name: "sh", Path: "/bin/sh", DefaultArgs: " -i", ShellType: ShellSh, Icon: "🐚"},
	}
	if plat == "darwin" {
		candidates = append([]DetectedShell{
			{Name: "zsh", Path: "/bin/zsh", DefaultArgs: " -i", ShellType: ShellZsh, Icon: "🐚"},
			{Name: "bash", Path: "/bin/bash", DefaultArgs: " -i", ShellType: ShellBash, Icon: "🐚"},
		}, candidates[2:]...)
	}
	if local := "/usr/local/bin/bash"; fileExists(local) {
		candidates = append(candidates, DetectedShell{Name: "bash (Homebrew)", Path: local, DefaultArgs: " -i", ShellType: ShellBash, Icon: "🐚"})
	}
	if pwsh := "/usr/local/bin/pwsh"; fileExists(pwsh) {
		candidates = append(candidates, DetectedShell{Name: "PowerShell 7", Path: pwsh, ShellType: ShellPwsh, Icon: "🔷"})
	}

	seen := map[string]bool{}
	var out []DetectedShell
	for _, c := range candidates {
		if !fileExists(c.Path) || seen[c.Path] {
			continue
		}
		seen[c.Path] = true
		out = append(out, c)
	}
	return out
}

func fileExists(p string) bool {
	if p == "" {
		return false
	}
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}
