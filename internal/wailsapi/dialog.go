package wailsapi

import (
	"os/exec"
	goruntime "runtime"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// OpenPath reveals a file or directory in the system file manager. Used by the
// frontend to open key folders, backup output paths, etc.
func (a *App) OpenPath(path string) error {
	var cmd *exec.Cmd
	switch goruntime.GOOS {
	case "windows":
		cmd = exec.Command("explorer", path)
	case "darwin":
		cmd = exec.Command("open", path)
	default:
		cmd = exec.Command("xdg-open", path)
	}
	return cmd.Start()
}

// PickZipFile prompts the user with a native open-file dialog filtered to .zip.
// Returns "" if the user cancelled.
func (a *App) PickZipFile(title string) (string, error) {
	return wruntime.OpenFileDialog(a.ctx, wruntime.OpenDialogOptions{
		Title: title,
		Filters: []wruntime.FileFilter{
			{DisplayName: "Zip archive (*.zip)", Pattern: "*.zip"},
		},
	})
}

// PickSaveZipFile prompts with a save-file dialog filtered to .zip.
func (a *App) PickSaveZipFile(title, defaultFilename string) (string, error) {
	return wruntime.SaveFileDialog(a.ctx, wruntime.SaveDialogOptions{
		Title:           title,
		DefaultFilename: defaultFilename,
		Filters: []wruntime.FileFilter{
			{DisplayName: "Zip archive (*.zip)", Pattern: "*.zip"},
		},
	})
}

// CopyToClipboard places text into the OS clipboard via the Wails runtime.
func (a *App) CopyToClipboard(text string) error {
	return wruntime.ClipboardSetText(a.ctx, text)
}
