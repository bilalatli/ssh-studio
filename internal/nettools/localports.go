package nettools

import (
	gnet "github.com/shirou/gopsutil/v4/net"
	"github.com/shirou/gopsutil/v4/process"
)

type LocalPort struct {
	Protocol  string `json:"protocol"`
	LocalIP   string `json:"localIp"`
	LocalPort uint32 `json:"localPort"`
	State     string `json:"state"`
	PID       int32  `json:"pid"`
	Process   string `json:"process,omitempty"`
}

// ListLocalPorts returns every TCP/UDP socket in LISTEN state, with the
// owning process when gopsutil can resolve it. Used by the Local Listening
// Ports tool to debug "address already in use" / verify forwards.
func (m *Manager) ListLocalPorts() ([]LocalPort, error) {
	conns, err := gnet.Connections("inet")
	if err != nil {
		return nil, err
	}
	procNames := map[int32]string{}
	out := make([]LocalPort, 0, len(conns))
	for _, c := range conns {
		state := c.Status
		if state != "LISTEN" && state != "NONE" && c.Type != 2 {
			continue
		}
		// UDP ("Type" 2) reports state as "" / "NONE" — keep them since
		// they're listening sockets too.
		proto := "tcp"
		if c.Type == 2 {
			proto = "udp"
			if state == "" {
				state = "LISTEN"
			}
		} else if state != "LISTEN" {
			continue
		}
		name := procNames[c.Pid]
		if name == "" && c.Pid > 0 {
			if p, err := process.NewProcess(c.Pid); err == nil {
				if n, err := p.Name(); err == nil {
					name = n
				}
			}
			procNames[c.Pid] = name
		}
		out = append(out, LocalPort{
			Protocol:  proto,
			LocalIP:   c.Laddr.IP,
			LocalPort: c.Laddr.Port,
			State:     state,
			PID:       c.Pid,
			Process:   name,
		})
	}
	return out, nil
}
