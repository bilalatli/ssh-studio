package sshimport

import (
	"bufio"
	"os"
	"path/filepath"
	"strings"
)

const IncludeLine = "Include config.d/*/*.sshconfig"

// HasIncludeDirective reports whether ~/.ssh/config already includes the
// workspace files. The dashboard uses this for its health indicator.
func HasIncludeDirective(sshDir string) (bool, error) {
	cfgPath := filepath.Join(sshDir, "config")
	data, err := os.ReadFile(cfgPath)
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	return hasInclude(string(data)), nil
}

// EnsureIncludeDirective guarantees ~/.ssh/config exists and that the workspace
// Include directive sits as the first non-comment directive in the file.
// Putting Include first ensures host-specific options loaded from workspace
// files take precedence over any later "Host *" globals (OpenSSH applies the
// first match per directive).
//
// Behavior:
//   - File missing → write the canonical Include line.
//   - First directive is already a recognized workspace-Include (any pattern
//     variant) → no-op; the user's chosen wording is preserved.
//   - Otherwise → strip every matching workspace-Include line from the file
//     and prepend the canonical line at the top.
func EnsureIncludeDirective(sshDir string) error {
	cfgPath := filepath.Join(sshDir, "config")

	data, err := os.ReadFile(cfgPath)
	if err != nil {
		if !os.IsNotExist(err) {
			return err
		}
		return os.WriteFile(cfgPath, []byte(IncludeLine+"\n"), 0600)
	}

	if firstDirectiveIsWorkspaceInclude(string(data)) {
		return nil
	}

	rebuilt := IncludeLine + "\n"
	for _, line := range strings.Split(string(data), "\n") {
		if isWorkspaceIncludeLine(strings.TrimSpace(line)) {
			continue
		}
		rebuilt += line + "\n"
	}
	// strings.Split yields an extra empty element when the original ends in
	// "\n"; that became a redundant trailing newline above. Trim one.
	if strings.HasSuffix(rebuilt, "\n\n") && !strings.HasSuffix(string(data), "\n\n") {
		rebuilt = rebuilt[:len(rebuilt)-1]
	}

	if rebuilt == string(data) {
		return nil
	}
	return os.WriteFile(cfgPath, []byte(rebuilt), 0600)
}

func hasInclude(content string) bool {
	s := bufio.NewScanner(strings.NewReader(content))
	for s.Scan() {
		if isWorkspaceIncludeLine(strings.TrimSpace(s.Text())) {
			return true
		}
	}
	return false
}

func firstDirectiveIsWorkspaceInclude(content string) bool {
	s := bufio.NewScanner(strings.NewReader(content))
	for s.Scan() {
		trimmed := strings.TrimSpace(s.Text())
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		return isWorkspaceIncludeLine(trimmed)
	}
	return false
}

func isWorkspaceIncludeLine(trimmed string) bool {
	if trimmed == "" || strings.HasPrefix(trimmed, "#") {
		return false
	}
	fields := strings.Fields(trimmed)
	if len(fields) < 2 || !strings.EqualFold(fields[0], "Include") {
		return false
	}
	for _, p := range fields[1:] {
		if matchesWorkspaceInclude(p) {
			return true
		}
	}
	return false
}

func matchesWorkspaceInclude(pattern string) bool {
	p := strings.Trim(pattern, `"`)
	p = filepath.ToSlash(p)
	targets := []string{
		"config.d/*/*.sshconfig",
		"config.d/**/*.sshconfig",
		"~/.ssh/config.d/*/*.sshconfig",
		"~/.ssh/config.d/**/*.sshconfig",
	}
	for _, t := range targets {
		if strings.EqualFold(p, t) {
			return true
		}
	}
	return false
}
