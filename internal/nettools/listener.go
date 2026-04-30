package nettools

import (
	"errors"
	"fmt"
	"io"
	"net"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
)

type ListenerInfo struct {
	ID        string    `json:"id"`
	Network   string    `json:"network"`
	Address   string    `json:"address"`
	StartedAt time.Time `json:"startedAt"`
}

// ListenerEvent is the payload emitted under nettools:listener:<id>.
type ListenerEvent struct {
	Kind    string    `json:"kind"` // "accept" | "data" | "close" | "error"
	ConnID  string    `json:"connId,omitempty"`
	Remote  string    `json:"remote,omitempty"`
	Text    string    `json:"text,omitempty"`
	Bytes   int       `json:"bytes,omitempty"`
	Message string    `json:"message,omitempty"`
	Time    time.Time `json:"time"`
}

type tcpListener struct {
	id      string
	network string
	address string
	started time.Time
	listen  net.Listener
	closed  atomic.Bool

	connMu sync.Mutex
	conns  map[string]net.Conn
}

func (l *tcpListener) close() {
	if !l.closed.CompareAndSwap(false, true) {
		return
	}
	if l.listen != nil {
		_ = l.listen.Close()
	}
	l.connMu.Lock()
	for _, c := range l.conns {
		_ = c.Close()
	}
	l.conns = map[string]net.Conn{}
	l.connMu.Unlock()
}

type StartListenerRequest struct {
	Network string `json:"network"` // "tcp" | "tcp4" | "tcp6"
	Host    string `json:"host"`    // empty => 0.0.0.0
	Port    int    `json:"port"`
}

func (m *Manager) StartTCPListener(req StartListenerRequest) (ListenerInfo, error) {
	network := req.Network
	if network == "" {
		network = "tcp"
	}
	if req.Port < 0 || req.Port > 65535 {
		return ListenerInfo{}, fmt.Errorf("port out of range")
	}
	host := req.Host
	if host == "" {
		host = "0.0.0.0"
	}
	addr := net.JoinHostPort(host, strconv.Itoa(req.Port))
	ln, err := net.Listen(network, addr)
	if err != nil {
		return ListenerInfo{}, err
	}

	l := &tcpListener{
		id:      uuid.NewString(),
		network: network,
		address: ln.Addr().String(),
		started: time.Now().UTC(),
		listen:  ln,
		conns:   map[string]net.Conn{},
	}

	m.mu.Lock()
	m.listeners[l.id] = l
	m.mu.Unlock()

	go m.acceptLoop(l)

	return ListenerInfo{ID: l.id, Network: l.network, Address: l.address, StartedAt: l.started}, nil
}

func (m *Manager) StopListener(id string) error {
	m.mu.Lock()
	l, ok := m.listeners[id]
	if ok {
		delete(m.listeners, id)
	}
	m.mu.Unlock()
	if !ok {
		return fmt.Errorf("listener not found: %s", id)
	}
	l.close()
	m.emit("nettools:listener:"+id, ListenerEvent{Kind: "close", Time: time.Now().UTC()})
	return nil
}

func (m *Manager) ListListeners() []ListenerInfo {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]ListenerInfo, 0, len(m.listeners))
	for _, l := range m.listeners {
		out = append(out, ListenerInfo{
			ID:        l.id,
			Network:   l.network,
			Address:   l.address,
			StartedAt: l.started,
		})
	}
	return out
}

func (m *Manager) acceptLoop(l *tcpListener) {
	defer func() { _ = recover() }()
	for {
		c, err := l.listen.Accept()
		if err != nil {
			if l.closed.Load() {
				return
			}
			if errors.Is(err, net.ErrClosed) {
				return
			}
			m.emit("nettools:listener:"+l.id, ListenerEvent{
				Kind: "error", Message: err.Error(), Time: time.Now().UTC(),
			})
			return
		}
		connID := uuid.NewString()
		l.connMu.Lock()
		l.conns[connID] = c
		l.connMu.Unlock()
		m.emit("nettools:listener:"+l.id, ListenerEvent{
			Kind: "accept", ConnID: connID, Remote: c.RemoteAddr().String(), Time: time.Now().UTC(),
		})
		go m.connLoop(l, connID, c)
	}
}

func (m *Manager) connLoop(l *tcpListener, connID string, c net.Conn) {
	defer func() {
		_ = c.Close()
		l.connMu.Lock()
		delete(l.conns, connID)
		l.connMu.Unlock()
		m.emit("nettools:listener:"+l.id, ListenerEvent{
			Kind: "close", ConnID: connID, Time: time.Now().UTC(),
		})
	}()
	buf := make([]byte, 4096)
	for {
		n, err := c.Read(buf)
		if n > 0 {
			m.emit("nettools:listener:"+l.id, ListenerEvent{
				Kind: "data", ConnID: connID, Text: string(buf[:n]), Bytes: n, Time: time.Now().UTC(),
			})
		}
		if err != nil {
			if l.closed.Load() || errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed) {
				return
			}
			m.emit("nettools:listener:"+l.id, ListenerEvent{
				Kind: "error", ConnID: connID, Message: err.Error(), Time: time.Now().UTC(),
			})
			return
		}
	}
}
