package sshimport

import (
	"os"
	"path/filepath"
	"strings"

	"ssh-studio/internal/config"
	"ssh-studio/internal/workspace"
)

func ImportDefault(wsMgr *workspace.Manager, sshDir string) (int, error) {
	if err := wsMgr.CreateWorkspace(workspace.DefaultName); err != nil {
		return 0, err
	}

	merged := &config.Config{}

	mainCfg := filepath.Join(sshDir, "config")
	if cfg, err := config.Parse(mainCfg); err == nil {
		merged.Globals = append(merged.Globals, cfg.Globals...)
		merged.Hosts = append(merged.Hosts, cfg.Hosts...)
	}

	entries, err := os.ReadDir(filepath.Join(sshDir, "config.d"))
	if err == nil {
		for _, e := range entries {
			if e.IsDir() {
				continue
			}
			p := filepath.Join(sshDir, "config.d", e.Name())
			cfg, err := config.Parse(p)
			if err != nil {
				continue
			}
			merged.Hosts = append(merged.Hosts, cfg.Hosts...)
		}
	}

	StripIncludeDirectives(merged)

	if len(merged.Hosts) == 0 && len(merged.Globals) == 0 {
		return 0, nil
	}

	if err := wsMgr.SaveConfig(workspace.DefaultName, merged); err != nil {
		return 0, err
	}
	return len(merged.Hosts), nil
}

// StripIncludeDirectives removes any "Include" option from cfg.Globals and from
// every Host's Options. Workspace files must never carry Include directives:
// they themselves are loaded by the Include directive in ~/.ssh/config, and
// nesting causes OpenSSH's recursive-include error.
func StripIncludeDirectives(cfg *config.Config) {
	if cfg == nil {
		return
	}
	cfg.Globals = filterOutInclude(cfg.Globals)
	for _, h := range cfg.Hosts {
		if h == nil {
			continue
		}
		h.Options = filterOutInclude(h.Options)
	}
}

func filterOutInclude(opts []config.Option) []config.Option {
	out := make([]config.Option, 0, len(opts))
	for _, o := range opts {
		if strings.EqualFold(o.Key, "Include") {
			continue
		}
		out = append(out, o)
	}
	return out
}
