// Package sshscan inspects ~/.ssh for hosts that live outside the
// app-managed workspace tree, so the dashboard can prompt the user to migrate
// them. The scan is read-only; mutations happen through Apply, which is
// always preceded by a full ~/.ssh backup.
package sshscan

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"ssh-studio/internal/backup"
	"ssh-studio/internal/config"
	"ssh-studio/internal/sshimport"
	"ssh-studio/internal/workspace"
)

// ExternalHost is a host directive found outside the workspace tree.
type ExternalHost struct {
	SourcePath string `json:"sourcePath"`
	Pattern    string `json:"pattern"`
}

// Plan summarizes what Apply will do. It is also rendered in the migration
// wizard for user confirmation.
type Plan struct {
	HasIncludeDirective bool           `json:"hasIncludeDirective"`
	TargetWorkspace     string         `json:"targetWorkspace"`
	Hosts               []ExternalHost `json:"hosts"`
	OrphanFiles         []string       `json:"orphanFiles"`
	StripFromMainConfig bool           `json:"stripFromMainConfig"`
	MainConfigPath      string         `json:"mainConfigPath"`
}

// HasMigrations is true when something is worth showing in the dashboard.
func (p Plan) HasMigrations() bool {
	return len(p.Hosts) > 0 || len(p.OrphanFiles) > 0
}

// Stats is the dashboard counts payload.
type Stats struct {
	WorkspaceCount      int  `json:"workspaceCount"`
	HostCount           int  `json:"hostCount"`
	KeyCount            int  `json:"keyCount"`
	HasIncludeDirective bool `json:"hasIncludeDirective"`
	ExternalHostCount   int  `json:"externalHostCount"`
	OrphanFileCount     int  `json:"orphanFileCount"`
}

// Scanner bundles everything sshscan needs from the host application. Pass
// the same workspace.Manager + sshDir + Backup that the rest of the app uses.
type Scanner struct {
	WS        *workspace.Manager
	SSHDir    string
	BackupMgr *backup.Manager
}

// Stats returns the high-level counters rendered on the dashboard.
func (s *Scanner) Stats() (Stats, error) {
	out := Stats{}
	names, err := s.WS.ListWorkspaces()
	if err != nil {
		return out, err
	}
	out.WorkspaceCount = len(names)

	for _, n := range names {
		cfg, err := s.WS.LoadConfig(n)
		if err == nil {
			out.HostCount += len(cfg.Hosts)
		}
		entries, err := os.ReadDir(s.WS.KeysDir(n))
		if err == nil {
			for _, e := range entries {
				if e.IsDir() {
					continue
				}
				name := e.Name()
				if strings.HasSuffix(name, ".pub") || strings.HasPrefix(name, ".") {
					continue
				}
				out.KeyCount++
			}
		}
	}

	if has, err := sshimport.HasIncludeDirective(s.SSHDir); err == nil {
		out.HasIncludeDirective = has
	}

	plan, err := s.BuildPlan()
	if err == nil {
		out.ExternalHostCount = len(plan.Hosts)
		out.OrphanFileCount = len(plan.OrphanFiles)
	}

	return out, nil
}

// BuildPlan walks ~/.ssh/config and ~/.ssh/config.d/ for host blocks that
// belong to no workspace. Idempotent and side-effect free.
//
// Slices are pre-allocated as empty (not nil) so the JSON returned to the
// frontend always serialises as `[]` — Go's encoding/json renders `nil`
// slices as `null`, which crashes any consumer that expects `.length`.
func (s *Scanner) BuildPlan() (Plan, error) {
	plan := Plan{
		TargetWorkspace: workspace.DefaultName,
		Hosts:           []ExternalHost{},
		OrphanFiles:     []string{},
	}
	if has, err := sshimport.HasIncludeDirective(s.SSHDir); err == nil {
		plan.HasIncludeDirective = has
	}

	// Hosts living directly in ~/.ssh/config.
	mainPath := filepath.Join(s.SSHDir, "config")
	plan.MainConfigPath = mainPath
	if cfg, err := config.Parse(mainPath); err == nil {
		for _, h := range cfg.Hosts {
			plan.Hosts = append(plan.Hosts, ExternalHost{SourcePath: mainPath, Pattern: hostPattern(h)})
		}
		if len(cfg.Hosts) > 0 {
			plan.StripFromMainConfig = true
		}
	}

	// Files under ~/.ssh/config.d/ that are not part of a workspace folder.
	cdRoot := s.WS.BaseDir
	wsDirs := map[string]bool{}
	if names, err := s.WS.ListWorkspaces(); err == nil {
		for _, n := range names {
			wsDirs[n] = true
		}
	}
	if entries, err := os.ReadDir(cdRoot); err == nil {
		for _, e := range entries {
			if e.IsDir() {
				if !wsDirs[e.Name()] {
					// Unknown directory under config.d/ — leave alone for
					// safety; flag it as orphan-listing only by name.
					plan.OrphanFiles = append(plan.OrphanFiles, filepath.Join(cdRoot, e.Name()))
				}
				continue
			}
			full := filepath.Join(cdRoot, e.Name())
			plan.OrphanFiles = append(plan.OrphanFiles, full)
			if cfg, err := config.Parse(full); err == nil {
				for _, h := range cfg.Hosts {
					plan.Hosts = append(plan.Hosts, ExternalHost{SourcePath: full, Pattern: hostPattern(h)})
				}
			}
		}
	}

	return plan, nil
}

// Apply performs the migration described by p. Steps:
//
//  1. Take a full backup of ~/.ssh into ssh_backup_pre-migrate_<ts>.zip and
//     return its path so the UI can show it.
//  2. Append every external Host block to the target workspace's config
//     (preserves order; no de-duplication — caller is responsible for
//     reviewing the preview before approving).
//  3. Strip Host blocks from ~/.ssh/config, leaving globals intact, then
//     re-run EnsureIncludeDirective so OpenSSH still loads workspace files.
//  4. Delete orphan files in ~/.ssh/config.d/ that lived outside any
//     workspace folder (directories are *not* removed — those need manual
//     review).
//
// Any failure after the backup leaves the backup behind for recovery.
func (s *Scanner) Apply() (string, error) {
	backupPath, err := s.BackupMgr.CreateBackup(filepath.Join(
		s.SSHDir,
		fmt.Sprintf("ssh_backup_pre-migrate_%s.zip", time.Now().Format("20060102_150405")),
	))
	if err != nil {
		return "", fmt.Errorf("backup: %w", err)
	}

	plan, err := s.BuildPlan()
	if err != nil {
		return backupPath, fmt.Errorf("build plan: %w", err)
	}
	if !plan.HasMigrations() {
		return backupPath, nil
	}

	target := plan.TargetWorkspace
	if !s.WS.Exists(target) {
		if err := s.WS.CreateWorkspace(target); err != nil {
			return backupPath, fmt.Errorf("create %s workspace: %w", target, err)
		}
	}

	wsCfg, err := s.WS.LoadConfig(target)
	if err != nil {
		return backupPath, fmt.Errorf("load target workspace: %w", err)
	}

	// Append hosts from every source file.
	mainPath := filepath.Join(s.SSHDir, "config")
	gathered := map[string]*config.Config{}
	if mainCfg, err := config.Parse(mainPath); err == nil {
		gathered[mainPath] = mainCfg
	}
	for _, f := range plan.OrphanFiles {
		st, err := os.Stat(f)
		if err != nil || st.IsDir() {
			continue
		}
		if cfg, err := config.Parse(f); err == nil {
			gathered[f] = cfg
		}
	}
	for _, c := range gathered {
		sshimport.StripIncludeDirectives(c)
		wsCfg.Hosts = append(wsCfg.Hosts, c.Hosts...)
	}
	if err := s.WS.SaveConfig(target, wsCfg); err != nil {
		return backupPath, fmt.Errorf("save target workspace: %w", err)
	}

	// Strip Host blocks from ~/.ssh/config but keep globals; Include is
	// re-asserted as the first directive by EnsureIncludeDirective below.
	if plan.StripFromMainConfig {
		if mainCfg, ok := gathered[mainPath]; ok {
			mainCfg.Hosts = nil
			if err := config.Save(mainPath, mainCfg); err != nil {
				return backupPath, fmt.Errorf("rewrite main config: %w", err)
			}
		}
	}
	if err := sshimport.EnsureIncludeDirective(s.SSHDir); err != nil {
		return backupPath, fmt.Errorf("ensure include: %w", err)
	}

	// Remove orphan files in config.d/ (only top-level files; unknown
	// directories are flagged but never deleted).
	for _, f := range plan.OrphanFiles {
		st, err := os.Stat(f)
		if err != nil || st.IsDir() {
			continue
		}
		_ = os.Remove(f)
	}

	return backupPath, nil
}

func hostPattern(h *config.Host) string {
	if h.Match != "" {
		return "Match " + h.Match
	}
	if len(h.Patterns) > 0 {
		return strings.Join(h.Patterns, " ")
	}
	return "(unnamed)"
}
