package backup

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type Manager struct {
	SSHDir string
}

func NewManager(sshDir string) *Manager {
	return &Manager{
		SSHDir: sshDir,
	}
}

var skippedBackupExts = map[string]struct{}{
	".json": {},
	".zip":  {},
	".rar":  {},
}

func (m *Manager) CreateBackup(destPath string) (string, error) {
	if destPath == "" {
		timestamp := time.Now().Format("20060102_150405")
		destPath = filepath.Join(m.SSHDir, fmt.Sprintf("ssh_backup_%s.zip", timestamp))
	}

	zipFile, err := os.Create(destPath)
	if err != nil {
		return "", err
	}
	defer zipFile.Close()

	archive := zip.NewWriter(zipFile)
	defer archive.Close()

	absDest, err := filepath.Abs(destPath)
	if err != nil {
		return "", err
	}

	err = filepath.Walk(m.SSHDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		if path == m.SSHDir {
			return nil
		}

		if !info.IsDir() {
			ext := strings.ToLower(filepath.Ext(info.Name()))
			if _, skip := skippedBackupExts[ext]; skip {
				return nil
			}

			absPath, absErr := filepath.Abs(path)
			if absErr == nil && absPath == absDest {
				return nil
			}
		}

		relPath, err := filepath.Rel(m.SSHDir, path)
		if err != nil {
			return err
		}
		relPath = filepath.ToSlash(relPath)

		header, err := zip.FileInfoHeader(info)
		if err != nil {
			return err
		}

		header.Name = relPath
		if info.IsDir() {
			header.Name += "/"
		} else {
			header.Method = zip.Deflate
		}

		writer, err := archive.CreateHeader(header)
		if err != nil {
			return err
		}

		if info.IsDir() {
			return nil
		}

		file, err := os.Open(path)
		if err != nil {
			return err
		}
		defer file.Close()

		_, err = io.Copy(writer, file)
		return err
	})
	if err != nil {
		return "", err
	}

	return destPath, nil
}

func (m *Manager) RestoreBackup(zipPath string) error {
	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer reader.Close()

	for _, file := range reader.File {
		targetPath := filepath.Join(m.SSHDir, file.Name)

		if !strings.HasPrefix(targetPath, filepath.Clean(m.SSHDir)+string(os.PathSeparator)) {
		}

		if file.FileInfo().IsDir() {
			os.MkdirAll(targetPath, file.Mode())
			continue
		}

		if err := os.MkdirAll(filepath.Dir(targetPath), 0755); err != nil {
			return err
		}

		outFile, err := os.OpenFile(targetPath, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, file.Mode())
		if err != nil {
			return err
		}

		rc, err := file.Open()
		if err != nil {
			outFile.Close()
			return err
		}

		_, err = io.Copy(outFile, rc)
		outFile.Close()
		rc.Close()
	}

	return nil
}
