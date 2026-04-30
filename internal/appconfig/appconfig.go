package appconfig

import (
	"encoding/json"
	"os"
	"path/filepath"
)

const FileName = "ssh-studio.json"

type Config struct {
	Initialized   bool   `json:"initialized"`
	ConfigDir     string `json:"config_dir"`
	IncludeInMain bool   `json:"include_in_main"`
	WindowWidth   int    `json:"window_width"`
	WindowHeight  int    `json:"window_height"`

	path string `json:"-"`
}

func Path(sshDir string) string {
	return filepath.Join(sshDir, FileName)
}

func Load(sshDir string) (*Config, error) {
	p := Path(sshDir)
	c := &Config{path: p}

	data, err := os.ReadFile(p)
	if err != nil {
		if os.IsNotExist(err) {
			c.ConfigDir = filepath.Join(sshDir, "config.d")
			c.IncludeInMain = true
			c.WindowWidth = 1000
			c.WindowHeight = 650
			return c, nil
		}
		return nil, err
	}
	if err := json.Unmarshal(data, c); err != nil {
		return nil, err
	}
	c.path = p
	if c.ConfigDir == "" {
		c.ConfigDir = filepath.Join(sshDir, "config.d")
	}
	if c.WindowWidth == 0 {
		c.WindowWidth = 1000
	}
	if c.WindowHeight == 0 {
		c.WindowHeight = 650
	}
	return c, nil
}

func (c *Config) Save() error {
	data, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(c.path), 0700); err != nil {
		return err
	}
	return os.WriteFile(c.path, data, 0600)
}

func (c *Config) Path() string { return c.path }
