package workspace

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"

	"ssh-studio/internal/config"
)

const DefaultName = "default"

var nameRegex = regexp.MustCompile(`^[a-z][a-z0-9_-]*$`)

type Manager struct {
	BaseDir string
}

func NewManager(baseDir string) *Manager {
	return &Manager{BaseDir: baseDir}
}

func (m *Manager) ValidateName(name string) error {
	if !nameRegex.MatchString(name) {
		return fmt.Errorf("invalid workspace name: %s (lowercase letters, digits, _ and -; must start with letter)", name)
	}
	return nil
}

func (m *Manager) Dir(name string) string {
	return filepath.Join(m.BaseDir, name)
}

func (m *Manager) ConfigFile(name string) string {
	return filepath.Join(m.BaseDir, name, name+".sshconfig")
}

func (m *Manager) KeysDir(name string) string {
	return filepath.Join(m.BaseDir, name, "keys")
}

func (m *Manager) Exists(name string) bool {
	_, err := os.Stat(m.Dir(name))
	return err == nil
}

func (m *Manager) CreateWorkspace(name string) error {
	if err := m.ValidateName(name); err != nil {
		return err
	}
	dir := m.Dir(name)
	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		return fmt.Errorf("workspace already exists: %s", name)
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	if err := os.MkdirAll(m.KeysDir(name), 0700); err != nil {
		return err
	}
	f, err := os.Create(m.ConfigFile(name))
	if err != nil {
		return err
	}
	return f.Close()
}

func (m *Manager) DeleteWorkspace(name string) error {
	if err := m.ValidateName(name); err != nil {
		return err
	}
	dir := m.Dir(name)
	if _, err := os.Stat(dir); os.IsNotExist(err) {
		return fmt.Errorf("workspace not found: %s", name)
	}
	return os.RemoveAll(dir)
}

func (m *Manager) ListWorkspaces() ([]string, error) {
	entries, err := os.ReadDir(m.BaseDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []string{}, nil
		}
		return nil, err
	}
	var names []string
	for _, e := range entries {
		if e.IsDir() {
			names = append(names, e.Name())
		}
	}
	sort.Slice(names, func(i, j int) bool {
		if names[i] == DefaultName {
			return true
		}
		if names[j] == DefaultName {
			return false
		}
		return names[i] < names[j]
	})
	return names, nil
}

func (m *Manager) LoadConfig(name string) (*config.Config, error) {
	return config.Parse(m.ConfigFile(name))
}

func (m *Manager) SaveConfig(name string, cfg *config.Config) error {
	return config.Save(m.ConfigFile(name), cfg)
}

func (m *Manager) HostPattern(workspace, suffix string) string {
	if workspace == DefaultName {
		return suffix
	}
	return workspace + "." + suffix
}

func (m *Manager) IsDefault(name string) bool {
	return name == DefaultName
}
