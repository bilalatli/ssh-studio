package wailsapi

import (
	"fmt"

	"ssh-studio/internal/workspace"
)

type WorkspaceInfo struct {
	Name      string `json:"name"`
	IsDefault bool   `json:"isDefault"`
	Dir       string `json:"dir"`
	KeysDir   string `json:"keysDir"`
}

func (a *App) ListWorkspaces() ([]WorkspaceInfo, error) {
	names, err := a.WS.ListWorkspaces()
	if err != nil {
		return nil, err
	}
	out := make([]WorkspaceInfo, 0, len(names))
	for _, n := range names {
		out = append(out, WorkspaceInfo{
			Name:      n,
			IsDefault: n == workspace.DefaultName,
			Dir:       a.WS.Dir(n),
			KeysDir:   a.WS.KeysDir(n),
		})
	}
	return out, nil
}

func (a *App) CreateWorkspace(name string) error {
	return a.WS.CreateWorkspace(name)
}

func (a *App) DeleteWorkspace(name string) error {
	return a.WS.DeleteWorkspace(name)
}

func (a *App) ValidateWorkspaceName(name string) error {
	return a.WS.ValidateName(name)
}

// HostPatternFor returns the on-disk pattern that would be written for a new
// host with the given suffix in the given workspace, so the UI can preview it.
func (a *App) HostPatternFor(workspaceName, suffix string) (string, error) {
	if !a.WS.Exists(workspaceName) {
		return "", fmt.Errorf("workspace not found: %s", workspaceName)
	}
	return a.WS.HostPattern(workspaceName, suffix), nil
}
