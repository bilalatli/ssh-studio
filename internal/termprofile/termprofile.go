// Package termprofile manages user-defined terminal profiles. A profile is a
// recipe for spawning a shell process: the binary path, default args, working
// directory, environment overrides, and the appearance hints used by xterm.js
// on the frontend (theme + font). Profiles are persisted as JSON next to the
// rest of the app's state under ~/.ssh/terminal-profiles.json.
package termprofile

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"github.com/google/uuid"
)

const FileName = "terminal-profiles.json"

// ShellType drives how the SSH launch template formats the spawn command for
// "Open in terminal" actions. "custom" disables templating — args are spawned
// verbatim and the SSH command (if any) is simply written to stdin.
type ShellType string

const (
	ShellBash       ShellType = "bash"
	ShellSh         ShellType = "sh"
	ShellZsh        ShellType = "zsh"
	ShellPowerShell ShellType = "powershell"
	ShellPwsh       ShellType = "pwsh"
	ShellCmd        ShellType = "cmd"
	ShellWSL        ShellType = "wsl"
	ShellCustom     ShellType = "custom"
)

// Theme captures the colors xterm.js needs to render a session. Empty strings
// fall back to xterm.js defaults at render time.
type Theme struct {
	Name          string `json:"name,omitempty"`
	Foreground    string `json:"foreground,omitempty"`
	Background    string `json:"background,omitempty"`
	Cursor        string `json:"cursor,omitempty"`
	CursorAccent  string `json:"cursorAccent,omitempty"`
	Selection     string `json:"selection,omitempty"`
	Black         string `json:"black,omitempty"`
	Red           string `json:"red,omitempty"`
	Green         string `json:"green,omitempty"`
	Yellow        string `json:"yellow,omitempty"`
	Blue          string `json:"blue,omitempty"`
	Magenta       string `json:"magenta,omitempty"`
	Cyan          string `json:"cyan,omitempty"`
	White         string `json:"white,omitempty"`
	BrightBlack   string `json:"brightBlack,omitempty"`
	BrightRed     string `json:"brightRed,omitempty"`
	BrightGreen   string `json:"brightGreen,omitempty"`
	BrightYellow  string `json:"brightYellow,omitempty"`
	BrightBlue    string `json:"brightBlue,omitempty"`
	BrightMagenta string `json:"brightMagenta,omitempty"`
	BrightCyan    string `json:"brightCyan,omitempty"`
	BrightWhite   string `json:"brightWhite,omitempty"`
}

// Profile is the user-facing terminal definition.
type Profile struct {
	ID                string            `json:"id"`
	Name              string            `json:"name"`
	CommandLine       string            `json:"commandLine"`
	StartingDirectory string            `json:"startingDirectory,omitempty"`
	Icon              string            `json:"icon,omitempty"`
	TabTitle          string            `json:"tabTitle,omitempty"`
	RunAsAdmin        bool              `json:"runAsAdmin,omitempty"`
	Hidden            bool              `json:"hidden,omitempty"`
	IsDefault         bool              `json:"isDefault,omitempty"`
	ShellType         ShellType         `json:"shellType"`
	Theme             Theme             `json:"theme"`
	FontFamily        string            `json:"fontFamily,omitempty"`
	FontSize          int               `json:"fontSize,omitempty"`
	Env               map[string]string `json:"env,omitempty"`
	CreatedAt         time.Time         `json:"createdAt"`
	UpdatedAt         time.Time         `json:"updatedAt"`
}

// Store is the on-disk profile registry.
type Store struct {
	path string

	mu       sync.RWMutex
	profiles map[string]*Profile
}

func NewStore(sshDir string) *Store {
	return &Store{
		path:     filepath.Join(sshDir, FileName),
		profiles: map[string]*Profile{},
	}
}

func (s *Store) Path() string { return s.path }

func (s *Store) Load() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	data, err := os.ReadFile(s.path)
	if err != nil {
		if os.IsNotExist(err) {
			s.profiles = map[string]*Profile{}
			return nil
		}
		return err
	}

	var list []*Profile
	if err := json.Unmarshal(data, &list); err != nil {
		return fmt.Errorf("parse %s: %w", s.path, err)
	}
	s.profiles = map[string]*Profile{}
	for _, p := range list {
		if p.ID == "" {
			p.ID = uuid.NewString()
		}
		s.profiles[p.ID] = p
	}
	return nil
}

func (s *Store) saveLocked() error {
	list := make([]*Profile, 0, len(s.profiles))
	for _, p := range s.profiles {
		list = append(list, p)
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Name < list[j].Name })
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0700); err != nil {
		return err
	}
	return os.WriteFile(s.path, data, 0600)
}

// List returns all profiles sorted by name; default profile (if any) is moved
// to the front.
func (s *Store) List() []*Profile {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]*Profile, 0, len(s.profiles))
	for _, p := range s.profiles {
		clone := *p
		out = append(out, &clone)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].IsDefault != out[j].IsDefault {
			return out[i].IsDefault
		}
		return out[i].Name < out[j].Name
	})
	return out
}

func (s *Store) Get(id string) (*Profile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	p, ok := s.profiles[id]
	if !ok {
		return nil, fmt.Errorf("profile not found: %s", id)
	}
	clone := *p
	return &clone, nil
}

// Default returns the profile flagged as default. If none are flagged, the
// first profile by name is returned. Returns ErrNoProfiles when the store is
// empty.
func (s *Store) Default() (*Profile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if len(s.profiles) == 0 {
		return nil, ErrNoProfiles
	}
	var fallback *Profile
	for _, p := range s.profiles {
		if p.IsDefault {
			clone := *p
			return &clone, nil
		}
		if fallback == nil || p.Name < fallback.Name {
			fallback = p
		}
	}
	clone := *fallback
	return &clone, nil
}

var ErrNoProfiles = errors.New("no terminal profiles configured")

// Save inserts or updates. ID is generated when empty.
func (s *Store) Save(p Profile) (*Profile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if p.Name == "" {
		return nil, fmt.Errorf("profile name is required")
	}
	if p.CommandLine == "" {
		return nil, fmt.Errorf("command line is required")
	}
	if p.ShellType == "" {
		p.ShellType = ShellCustom
	}
	now := time.Now().UTC()
	if p.ID == "" {
		p.ID = uuid.NewString()
		p.CreatedAt = now
	} else if existing, ok := s.profiles[p.ID]; ok {
		p.CreatedAt = existing.CreatedAt
	} else {
		p.CreatedAt = now
	}
	p.UpdatedAt = now

	if p.IsDefault {
		for id, other := range s.profiles {
			if id != p.ID && other.IsDefault {
				other.IsDefault = false
			}
		}
	}

	clone := p
	s.profiles[p.ID] = &clone
	if err := s.saveLocked(); err != nil {
		return nil, err
	}
	out := clone
	return &out, nil
}

func (s *Store) Delete(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.profiles[id]; !ok {
		return fmt.Errorf("profile not found: %s", id)
	}
	delete(s.profiles, id)
	return s.saveLocked()
}

func (s *Store) SetDefault(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	target, ok := s.profiles[id]
	if !ok {
		return fmt.Errorf("profile not found: %s", id)
	}
	for _, p := range s.profiles {
		p.IsDefault = false
	}
	target.IsDefault = true
	return s.saveLocked()
}

// SeedIfEmpty populates the store with whatever shells the auto-detector found.
// Does nothing if profiles already exist.
func (s *Store) SeedIfEmpty(detected []DetectedShell) error {
	s.mu.Lock()
	if len(s.profiles) > 0 {
		s.mu.Unlock()
		return nil
	}
	s.mu.Unlock()

	for i, d := range detected {
		p := Profile{
			Name:        d.Name,
			CommandLine: quoteIfNeeded(d.Path) + d.DefaultArgs,
			Icon:        d.Icon,
			ShellType:   d.ShellType,
			IsDefault:   i == 0,
			Theme:       PresetThemes[0],
			FontFamily:  "Cascadia Mono, Consolas, Menlo, monospace",
			FontSize:    13,
		}
		if _, err := s.Save(p); err != nil {
			return err
		}
	}
	return nil
}

func quoteIfNeeded(path string) string {
	if path == "" {
		return ""
	}
	for _, r := range path {
		if r == ' ' {
			return `"` + path + `"`
		}
	}
	return path
}

// PresetThemes is a small built-in palette frontend code can reference by
// index. Stored on the profile via Theme.Name → frontend reads.
var PresetThemes = []Theme{
	{
		Name:       "Default Dark",
		Foreground: "#e5e7eb",
		Background: "#161a1f",
		Cursor:     "#e5e7eb",
		Selection:  "#3a3f4b",
	},
	{
		Name:       "Solarized Dark",
		Foreground: "#93a1a1",
		Background: "#002b36",
		Cursor:     "#93a1a1",
		Selection:  "#073642",
	},
	{
		Name:       "Dracula",
		Foreground: "#f8f8f2",
		Background: "#282a36",
		Cursor:     "#f8f8f2",
		Selection:  "#44475a",
	},
	{
		Name:       "Monokai",
		Foreground: "#f8f8f2",
		Background: "#272822",
		Cursor:     "#f8f8f2",
		Selection:  "#49483e",
	},
	{
		Name:       "Default Light",
		Foreground: "#1f2937",
		Background: "#fafafa",
		Cursor:     "#1f2937",
		Selection:  "#cbd5e1",
	},
}
