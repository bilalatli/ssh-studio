package wailsapi

import (
	"ssh-studio/internal/sshimport"
	"ssh-studio/internal/sshscan"
)

func (a *App) scanner() *sshscan.Scanner {
	return &sshscan.Scanner{WS: a.WS, SSHDir: a.SSHDir, BackupMgr: a.Backup}
}

func (a *App) GetDashboardStats() (sshscan.Stats, error) {
	return a.scanner().Stats()
}

func (a *App) GetMigrationPlan() (sshscan.Plan, error) {
	return a.scanner().BuildPlan()
}

// ApplyMigration runs the migration plan and returns the backup zip path so
// the UI can surface it prominently — recovery starts from that file.
func (a *App) ApplyMigration() (string, error) {
	return a.scanner().Apply()
}

// EnsureIncludeDirective is exposed so the dashboard health-check action can
// re-add the Include line if a user removed it manually.
func (a *App) EnsureIncludeDirective() error {
	return sshimport.EnsureIncludeDirective(a.SSHDir)
}
