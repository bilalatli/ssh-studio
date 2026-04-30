package nettools

import (
	"crypto/md5"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"strings"

	"golang.org/x/crypto/ssh"
)

type FingerprintRequest struct {
	PublicKey string `json:"publicKey"`
}

type FingerprintResult struct {
	Algorithm string `json:"algorithm"`
	Comment   string `json:"comment"`
	BitSize   int    `json:"bitSize"`
	SHA256    string `json:"sha256"`
	MD5       string `json:"md5"`
	Error     string `json:"error,omitempty"`
}

// ComputeFingerprint accepts an OpenSSH-formatted public key (one line:
// "<algo> <base64> [comment]") and returns SHA256/MD5 fingerprints, useful
// when verifying entries against known_hosts or remote-server output.
func (m *Manager) ComputeFingerprint(req FingerprintRequest) FingerprintResult {
	line := strings.TrimSpace(req.PublicKey)
	if line == "" {
		return FingerprintResult{Error: "empty input"}
	}
	pub, comment, _, _, err := ssh.ParseAuthorizedKey([]byte(line))
	if err != nil {
		return FingerprintResult{Error: err.Error()}
	}
	raw := pub.Marshal()

	sha := sha256.Sum256(raw)
	sha256B64 := strings.TrimRight(base64.StdEncoding.EncodeToString(sha[:]), "=")
	md5sum := md5.Sum(raw)
	md5Hex := hex.EncodeToString(md5sum[:])

	res := FingerprintResult{
		Algorithm: pub.Type(),
		Comment:   comment,
		SHA256:    "SHA256:" + sha256B64,
		MD5:       "MD5:" + insertColons(md5Hex),
	}

	if cp, ok := pub.(ssh.CryptoPublicKey); ok {
		_ = cp // bit size depends on key kind; ParseAuthorizedKey already
		// accepted us — leave bit-size detection out for now to avoid pulling
		// in per-algorithm reflection.
	}

	return res
}

func insertColons(hexStr string) string {
	if len(hexStr) <= 2 {
		return hexStr
	}
	var sb strings.Builder
	for i := 0; i < len(hexStr); i += 2 {
		if i > 0 {
			sb.WriteByte(':')
		}
		end := i + 2
		if end > len(hexStr) {
			end = len(hexStr)
		}
		sb.WriteString(hexStr[i:end])
	}
	return sb.String()
}

// silence unused import warnings if compiler reorders things — keep fmt
// available for future error formatting.
var _ = fmt.Sprintf
