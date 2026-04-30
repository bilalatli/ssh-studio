package wailsapi

import (
	"fmt"
	"strings"

	"ssh-studio/internal/config"
	"ssh-studio/internal/workspace"
)

type OptionDTO struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type HostDTO struct {
	Patterns []string    `json:"patterns"`
	Match    string      `json:"match"`
	Options  []OptionDTO `json:"options"`
	Comments []string    `json:"comments"`
}

type WorkspaceConfigDTO struct {
	Globals []OptionDTO `json:"globals"`
	Hosts   []HostDTO   `json:"hosts"`
}

func toHostDTO(h *config.Host) HostDTO {
	opts := make([]OptionDTO, 0, len(h.Options))
	for _, o := range h.Options {
		opts = append(opts, OptionDTO{Key: o.Key, Value: o.Value})
	}
	return HostDTO{
		Patterns: append([]string(nil), h.Patterns...),
		Match:    h.Match,
		Options:  opts,
		Comments: append([]string(nil), h.Comments...),
	}
}

func fromHostDTO(d HostDTO) *config.Host {
	opts := make([]config.Option, 0, len(d.Options))
	for _, o := range d.Options {
		opts = append(opts, config.Option{Key: o.Key, Value: o.Value})
	}
	return &config.Host{
		Patterns: append([]string(nil), d.Patterns...),
		Match:    d.Match,
		Options:  opts,
		Comments: append([]string(nil), d.Comments...),
	}
}

func (a *App) LoadWorkspaceConfig(name string) (*WorkspaceConfigDTO, error) {
	cfg, err := a.WS.LoadConfig(name)
	if err != nil {
		return nil, err
	}
	out := &WorkspaceConfigDTO{
		Globals: make([]OptionDTO, 0, len(cfg.Globals)),
		Hosts:   make([]HostDTO, 0, len(cfg.Hosts)),
	}
	for _, g := range cfg.Globals {
		out.Globals = append(out.Globals, OptionDTO{Key: g.Key, Value: g.Value})
	}
	for _, h := range cfg.Hosts {
		out.Hosts = append(out.Hosts, toHostDTO(h))
	}
	return out, nil
}

func (a *App) SaveWorkspaceConfig(name string, dto WorkspaceConfigDTO) error {
	cfg := &config.Config{
		Globals: make([]config.Option, 0, len(dto.Globals)),
		Hosts:   make([]*config.Host, 0, len(dto.Hosts)),
	}
	for _, g := range dto.Globals {
		cfg.Globals = append(cfg.Globals, config.Option{Key: g.Key, Value: g.Value})
	}
	for i := range dto.Hosts {
		cfg.Hosts = append(cfg.Hosts, fromHostDTO(dto.Hosts[i]))
	}
	return a.WS.SaveConfig(name, cfg)
}

// ApplyHostPatternRules normalizes a host pattern according to workspace rules:
// non-default workspaces prefix new hosts with `<workspace>.`. Returns the
// canonical patterns slice (single-entry for new hosts; whitespace-split for
// existing edits).
func (a *App) ApplyHostPatternRules(workspaceName, raw string, isNew bool) ([]string, error) {
	pat := strings.TrimSpace(raw)
	if pat == "" {
		return nil, fmt.Errorf("host pattern is required")
	}
	if isNew && workspaceName != workspace.DefaultName {
		return []string{workspaceName + "." + pat}, nil
	}
	return strings.Fields(pat), nil
}
