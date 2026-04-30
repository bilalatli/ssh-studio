package wailsapi

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"ssh-studio/internal/keygen"
)

type KeyEntryDTO struct {
	Name        string `json:"name"`
	PrivatePath string `json:"privatePath"`
	PublicPath  string `json:"publicPath"`
	HasPublic   bool   `json:"hasPublic"`
}

// KeysDirExists reports whether the workspace's `keys/` directory is present
// on disk. Used by the UI to gate actions that need the folder (Open in
// explorer, key generation) behind a confirmation step.
func (a *App) KeysDirExists(workspaceName string) (bool, error) {
	if !a.WS.Exists(workspaceName) {
		return false, fmt.Errorf("workspace not found: %s", workspaceName)
	}
	st, err := os.Stat(a.WS.KeysDir(workspaceName))
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	return st.IsDir(), nil
}

// EnsureKeysDir creates the workspace's `keys/` directory if missing.
func (a *App) EnsureKeysDir(workspaceName string) error {
	if !a.WS.Exists(workspaceName) {
		return fmt.Errorf("workspace not found: %s", workspaceName)
	}
	return os.MkdirAll(a.WS.KeysDir(workspaceName), 0700)
}

func (a *App) ListKeys(workspaceName string) ([]KeyEntryDTO, error) {
	dir := a.WS.KeysDir(workspaceName)
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return []KeyEntryDTO{}, nil
		}
		return nil, err
	}

	pubs := map[string]string{}
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		n := e.Name()
		if strings.HasSuffix(n, ".pub") {
			pubs[strings.TrimSuffix(n, ".pub")] = filepath.Join(dir, n)
		}
	}

	out := make([]KeyEntryDTO, 0, len(entries))
	for _, e := range entries {
		if e.IsDir() {
			continue
		}
		n := e.Name()
		if strings.HasSuffix(n, ".pub") || strings.HasPrefix(n, ".") {
			continue
		}
		k := KeyEntryDTO{Name: n, PrivatePath: filepath.Join(dir, n)}
		if p, ok := pubs[n]; ok {
			k.PublicPath = p
			k.HasPublic = true
		}
		out = append(out, k)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

func (a *App) ReadPublicKey(workspaceName, keyName string) (string, error) {
	dir := a.WS.KeysDir(workspaceName)
	p := filepath.Join(dir, keyName+".pub")
	data, err := os.ReadFile(p)
	if err != nil {
		return "", err
	}
	return string(data), nil
}

func (a *App) DeleteKey(workspaceName, keyName string) error {
	dir := a.WS.KeysDir(workspaceName)
	priv := filepath.Join(dir, keyName)
	pub := priv + ".pub"
	if err := os.Remove(priv); err != nil && !os.IsNotExist(err) {
		return err
	}
	_ = os.Remove(pub)
	return nil
}

type KeygenRequest struct {
	Workspace string `json:"workspace"`
	Filename  string `json:"filename"`
	Type      string `json:"type"`
	Bits      int    `json:"bits"`
	Comment   string `json:"comment"`
}

type KeygenResult struct {
	PrivatePath string `json:"privatePath"`
	PublicPath  string `json:"publicPath"`
}

func (a *App) GenerateKey(req KeygenRequest) (*KeygenResult, error) {
	if !a.WS.Exists(req.Workspace) {
		return nil, fmt.Errorf("workspace not found: %s", req.Workspace)
	}
	filename := strings.TrimSpace(req.Filename)
	if filename == "" {
		return nil, fmt.Errorf("filename is required")
	}
	dir := a.WS.KeysDir(req.Workspace)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	path := filepath.Join(dir, filename)
	if err := a.Keygen.Generate(keygen.Options{
		Path:    path,
		Type:    req.Type,
		Bits:    req.Bits,
		Comment: req.Comment,
	}); err != nil {
		return nil, err
	}
	return &KeygenResult{PrivatePath: path, PublicPath: path + ".pub"}, nil
}

func (a *App) DefaultKeyFilename(keyType string) string {
	return keygen.DefaultFilename(keyType)
}
