package wailsapi

func (a *App) CreateBackup(destPath string) (string, error) {
	return a.Backup.CreateBackup(destPath)
}

func (a *App) RestoreBackup(zipPath string) error {
	return a.Backup.RestoreBackup(zipPath)
}
