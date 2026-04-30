package config

import (
	"bufio"
	"fmt"
	"os"
	"strings"
)

type Option struct {
	Key   string
	Value string
}

type Host struct {
	Patterns []string
	Match    string
	Options  []Option
	Comments []string
}

type Config struct {
	Globals []Option
	Hosts   []*Host
}

func (h *Host) Get(key string) string {
	lk := strings.ToLower(key)
	for _, o := range h.Options {
		if strings.ToLower(o.Key) == lk {
			return o.Value
		}
	}
	return ""
}

func (h *Host) GetAll(key string) []string {
	lk := strings.ToLower(key)
	var out []string
	for _, o := range h.Options {
		if strings.ToLower(o.Key) == lk {
			out = append(out, o.Value)
		}
	}
	return out
}

func (h *Host) Set(key, value string) {
	lk := strings.ToLower(key)
	for i, o := range h.Options {
		if strings.ToLower(o.Key) == lk {
			if value == "" {
				h.Options = append(h.Options[:i], h.Options[i+1:]...)
				return
			}
			h.Options[i].Value = value
			return
		}
	}
	if value != "" {
		h.Options = append(h.Options, Option{Key: key, Value: value})
	}
}

func (h *Host) Remove(key string) {
	lk := strings.ToLower(key)
	out := h.Options[:0]
	for _, o := range h.Options {
		if strings.ToLower(o.Key) != lk {
			out = append(out, o)
		}
	}
	h.Options = out
}

func (h *Host) SetMulti(key string, values []string) {
	h.Remove(key)
	for _, v := range values {
		if v = strings.TrimSpace(v); v != "" {
			h.Options = append(h.Options, Option{Key: key, Value: v})
		}
	}
}

func (h *Host) Name() string {
	if h.Match != "" {
		return "Match " + h.Match
	}
	if len(h.Patterns) > 0 {
		return h.Patterns[0]
	}
	return ""
}

func Parse(path string) (*Config, error) {
	file, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return &Config{}, nil
		}
		return nil, err
	}
	defer file.Close()

	cfg := &Config{}
	var currentHost *Host
	var currentComments []string

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := scanner.Text()
		trimmed := strings.TrimSpace(line)

		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			currentComments = append(currentComments, line)
			continue
		}

		parts := strings.Fields(trimmed)
		if len(parts) < 2 {
			currentComments = append(currentComments, line)
			continue
		}

		key := parts[0]
		value := strings.Join(parts[1:], " ")
		lkey := strings.ToLower(key)

		switch lkey {
		case "host":
			currentHost = &Host{Patterns: parts[1:], Comments: trimBlankLines(currentComments)}
			cfg.Hosts = append(cfg.Hosts, currentHost)
			currentComments = nil
		case "match":
			currentHost = &Host{Match: value, Comments: trimBlankLines(currentComments)}
			cfg.Hosts = append(cfg.Hosts, currentHost)
			currentComments = nil
		default:
			opt := Option{Key: key, Value: value}
			if currentHost != nil {
				currentHost.Options = append(currentHost.Options, opt)
			} else {
				cfg.Globals = append(cfg.Globals, opt)
			}
		}
	}

	return cfg, scanner.Err()
}

// trimBlankLines drops leading and trailing whitespace-only lines from a
// captured comment block. Without this the parser folds the blank line that
// Save() writes between hosts back into the next host's Comments slice, and
// every round-trip through the editor accumulates one more blank line.
func trimBlankLines(lines []string) []string {
	start, end := 0, len(lines)
	for start < end && strings.TrimSpace(lines[start]) == "" {
		start++
	}
	for end > start && strings.TrimSpace(lines[end-1]) == "" {
		end--
	}
	if start == 0 && end == len(lines) {
		return lines
	}
	if start == end {
		return nil
	}
	return lines[start:end]
}

func Save(path string, cfg *Config) error {
	file, err := os.Create(path)
	if err != nil {
		return err
	}
	defer file.Close()

	w := bufio.NewWriter(file)

	for _, opt := range cfg.Globals {
		fmt.Fprintf(w, "%s %s\n", opt.Key, opt.Value)
	}

	for i, host := range cfg.Hosts {
		if i > 0 || len(cfg.Globals) > 0 {
			fmt.Fprintln(w)
		}
		for _, c := range host.Comments {
			fmt.Fprintln(w, c)
		}
		if host.Match != "" {
			fmt.Fprintf(w, "Match %s\n", host.Match)
		} else {
			fmt.Fprintf(w, "Host %s\n", strings.Join(host.Patterns, " "))
		}
		for _, opt := range host.Options {
			fmt.Fprintf(w, "    %s %s\n", opt.Key, opt.Value)
		}
	}

	return w.Flush()
}
