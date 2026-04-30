package wailsapi

import (
	"fmt"
	"net"
	"os"
	"os/user"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"golang.org/x/crypto/ssh"
)

type ConnectionTestResult struct {
	Success       bool   `json:"success"`
	ServerVersion string `json:"serverVersion,omitempty"`
	AuthMethod    string `json:"authMethod,omitempty"`
	LatencyMs     int    `json:"latencyMs,omitempty"`
	Error         string `json:"error,omitempty"`
	Warning       string `json:"warning,omitempty"`
}

// TestConnection performs a one-shot SSH handshake against the host described
// by `host` to confirm that the connection details work. It does *not* run any
// command on the remote — the session is closed immediately after the
// handshake. Host-key verification is intentionally skipped (the result carries
// a Warning to that effect) since this is a configuration smoke test, not a
// production connection.
func (a *App) TestConnection(_ string, host HostDTO) ConnectionTestResult {
	res := ConnectionTestResult{
		Warning: "Host-key verification is skipped during test.",
	}

	if strings.TrimSpace(host.Match) != "" {
		res.Error = "Match-based entries cannot be tested directly."
		return res
	}

	hostName := getHostOpt(host, "HostName")
	if hostName == "" {
		res.Error = "HostName is required to test the connection."
		return res
	}

	if pj := getHostOpt(host, "ProxyJump"); pj != "" {
		res.Error = "ProxyJump is not supported by Test Connection yet."
		return res
	}
	if pc := getHostOpt(host, "ProxyCommand"); pc != "" {
		res.Error = "ProxyCommand is not supported by Test Connection."
		return res
	}

	username := getHostOpt(host, "User")
	if username == "" {
		if cur, err := user.Current(); err == nil {
			username = cur.Username
		}
	}
	if username == "" {
		res.Error = "User is empty and the current OS user could not be detected."
		return res
	}

	port := 22
	if p := getHostOpt(host, "Port"); p != "" {
		if n, err := strconv.Atoi(p); err == nil && n > 0 {
			port = n
		}
	}

	timeout := 10 * time.Second
	if t := getHostOpt(host, "ConnectTimeout"); t != "" {
		if n, err := strconv.Atoi(t); err == nil && n > 0 {
			timeout = time.Duration(n) * time.Second
		}
	}

	home, _ := os.UserHomeDir()

	var auths []ssh.AuthMethod
	var keyNotes []string
	for _, o := range host.Options {
		if !strings.EqualFold(o.Key, "IdentityFile") {
			continue
		}
		path := expandTilde(strings.TrimSpace(o.Value), home)
		if path == "" {
			continue
		}
		signer, err := loadSSHSigner(path)
		if err != nil {
			keyNotes = append(keyNotes, fmt.Sprintf("%s: %s", filepath.Base(path), err))
			continue
		}
		auths = append(auths, ssh.PublicKeys(signer))
	}

	if len(auths) == 0 {
		msg := "No usable IdentityFile loaded for publickey auth."
		if len(keyNotes) > 0 {
			msg += " (" + strings.Join(keyNotes, "; ") + ")"
		}
		res.Error = msg
		return res
	}

	cfg := &ssh.ClientConfig{
		User:            username,
		Auth:            auths,
		HostKeyCallback: ssh.InsecureIgnoreHostKey(), // test only — see Warning
		Timeout:         timeout,
	}

	addr := net.JoinHostPort(hostName, strconv.Itoa(port))
	start := time.Now()
	client, err := ssh.Dial("tcp", addr, cfg)
	latency := int(time.Since(start) / time.Millisecond)
	if err != nil {
		res.Error = err.Error()
		if len(keyNotes) > 0 {
			res.Error += "  [keys: " + strings.Join(keyNotes, "; ") + "]"
		}
		return res
	}
	defer client.Close()

	res.Success = true
	res.ServerVersion = strings.TrimSpace(string(client.ServerVersion()))
	res.AuthMethod = "publickey"
	res.LatencyMs = latency
	return res
}

func getHostOpt(h HostDTO, key string) string {
	lk := strings.ToLower(key)
	for _, o := range h.Options {
		if strings.ToLower(o.Key) == lk {
			return strings.TrimSpace(o.Value)
		}
	}
	return ""
}

func expandTilde(p, home string) string {
	if home == "" {
		return p
	}
	if p == "~" {
		return home
	}
	if strings.HasPrefix(p, "~/") || strings.HasPrefix(p, `~\`) {
		return filepath.Join(home, p[2:])
	}
	return p
}

func loadSSHSigner(path string) (ssh.Signer, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	signer, err := ssh.ParsePrivateKey(data)
	if err != nil {
		if _, ok := err.(*ssh.PassphraseMissingError); ok {
			return nil, fmt.Errorf("passphrase-protected key not supported")
		}
		return nil, err
	}
	return signer, nil
}
