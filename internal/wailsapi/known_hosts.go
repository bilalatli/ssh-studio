package wailsapi

import (
	"fmt"
	"os"
	"path/filepath"
)

// KnownHostsDTO is the snapshot returned to the editor. Path is always set
// (even when the file is missing) so the UI can show where it would be
// written, and Exists tells the editor whether the file is currently empty
// because it has never been created vs. because the user blanked it.
type KnownHostsDTO struct {
	Path    string `json:"path"`
	Content string `json:"content"`
	Exists  bool   `json:"exists"`
}

func (a *App) KnownHostsPath() string {
	return filepath.Join(a.SSHDir, "known_hosts")
}

func (a *App) ReadKnownHosts() (KnownHostsDTO, error) {
	path := a.KnownHostsPath()
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return KnownHostsDTO{Path: path, Content: "", Exists: false}, nil
		}
		return KnownHostsDTO{}, err
	}
	return KnownHostsDTO{Path: path, Content: string(data), Exists: true}, nil
}

// WriteKnownHosts writes the buffer to ~/.ssh/known_hosts atomically (tmp
// file + rename) so an editor save never leaves the host-key store in a
// half-written state. The file mode stays 0600 because OpenSSH refuses to
// trust a known_hosts file with looser permissions.
func (a *App) WriteKnownHosts(content string) error {
	path := a.KnownHostsPath()
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return fmt.Errorf("ensure ~/.ssh: %w", err)
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), ".known_hosts.*.tmp")
	if err != nil {
		return fmt.Errorf("create temp: %w", err)
	}
	tmpPath := tmp.Name()
	cleanup := func() { _ = os.Remove(tmpPath) }
	if _, err := tmp.WriteString(content); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("write temp: %w", err)
	}
	if err := tmp.Close(); err != nil {
		cleanup()
		return fmt.Errorf("close temp: %w", err)
	}
	if err := os.Chmod(tmpPath, 0600); err != nil {
		cleanup()
		return fmt.Errorf("chmod: %w", err)
	}
	if err := os.Rename(tmpPath, path); err != nil {
		cleanup()
		return fmt.Errorf("rename: %w", err)
	}
	return nil
}
