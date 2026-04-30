package keygen

import (
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"encoding/pem"
	"fmt"
	"os"

	"golang.org/x/crypto/ssh"
)

type Generator struct{}

func NewGenerator() *Generator { return &Generator{} }

type Options struct {
	Path    string
	Type    string
	Bits    int
	Comment string
}

func (g *Generator) Generate(opts Options) error {
	if opts.Path == "" {
		return fmt.Errorf("path is required")
	}
	if _, err := os.Stat(opts.Path); err == nil {
		return fmt.Errorf("file already exists: %s", opts.Path)
	}

	keyType := opts.Type
	if keyType == "" {
		keyType = "ed25519"
	}

	var (
		privPEM *pem.Block
		pubKey  ssh.PublicKey
		err     error
	)

	switch keyType {
	case "ed25519":
		pub, priv, e := ed25519.GenerateKey(rand.Reader)
		if e != nil {
			return e
		}
		privPEM, err = ssh.MarshalPrivateKey(priv, opts.Comment)
		if err != nil {
			return err
		}
		pubKey, err = ssh.NewPublicKey(pub)
		if err != nil {
			return err
		}
	case "rsa":
		bits := opts.Bits
		if bits == 0 {
			bits = 3072
		}
		if bits < 2048 {
			return fmt.Errorf("rsa bits must be >= 2048")
		}
		priv, e := rsa.GenerateKey(rand.Reader, bits)
		if e != nil {
			return e
		}
		privPEM, err = ssh.MarshalPrivateKey(priv, opts.Comment)
		if err != nil {
			return err
		}
		pubKey, err = ssh.NewPublicKey(&priv.PublicKey)
		if err != nil {
			return err
		}
	case "ecdsa":
		bits := opts.Bits
		if bits == 0 {
			bits = 256
		}
		var curve elliptic.Curve
		switch bits {
		case 256:
			curve = elliptic.P256()
		case 384:
			curve = elliptic.P384()
		case 521:
			curve = elliptic.P521()
		default:
			return fmt.Errorf("ecdsa bits must be 256, 384, or 521")
		}
		priv, e := ecdsa.GenerateKey(curve, rand.Reader)
		if e != nil {
			return e
		}
		privPEM, err = ssh.MarshalPrivateKey(priv, opts.Comment)
		if err != nil {
			return err
		}
		pubKey, err = ssh.NewPublicKey(&priv.PublicKey)
		if err != nil {
			return err
		}
	default:
		return fmt.Errorf("unsupported key type: %s", keyType)
	}

	privBytes := pem.EncodeToMemory(privPEM)
	if err := os.WriteFile(opts.Path, privBytes, 0600); err != nil {
		return err
	}

	pubBytes := ssh.MarshalAuthorizedKey(pubKey)
	if opts.Comment != "" {
		pubBytes = append(pubBytes[:len(pubBytes)-1], ' ')
		pubBytes = append(pubBytes, []byte(opts.Comment)...)
		pubBytes = append(pubBytes, '\n')
	}
	if err := os.WriteFile(opts.Path+".pub", pubBytes, 0644); err != nil {
		return err
	}

	return nil
}

func DefaultFilename(keyType string) string {
	switch keyType {
	case "rsa":
		return "id_rsa"
	case "ecdsa":
		return "id_ecdsa"
	default:
		return "id_ed25519"
	}
}
