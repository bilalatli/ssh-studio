package nettools

import (
	"net"
	"strconv"
	"time"
)

type ProbeRequest struct {
	Host      string `json:"host"`
	Port      int    `json:"port"`
	TimeoutMs int    `json:"timeoutMs"`
	Network   string `json:"network"` // "tcp" | "tcp4" | "tcp6"
}

type ProbeResult struct {
	Success   bool   `json:"success"`
	LatencyMs int    `json:"latencyMs"`
	Error     string `json:"error,omitempty"`
	Resolved  string `json:"resolved,omitempty"`
}

// TCPProbe attempts a TCP connect and reports the round-trip latency. The
// connection is closed immediately — this is purely a reachability check.
func (m *Manager) TCPProbe(req ProbeRequest) ProbeResult {
	timeout := time.Duration(req.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = 5 * time.Second
	}
	network := req.Network
	if network == "" {
		network = "tcp"
	}
	addr := net.JoinHostPort(req.Host, strconv.Itoa(req.Port))

	start := time.Now()
	conn, err := net.DialTimeout(network, addr, timeout)
	latency := int(time.Since(start) / time.Millisecond)
	if err != nil {
		return ProbeResult{Success: false, LatencyMs: latency, Error: err.Error()}
	}
	resolved := conn.RemoteAddr().String()
	_ = conn.Close()
	return ProbeResult{Success: true, LatencyMs: latency, Resolved: resolved}
}
