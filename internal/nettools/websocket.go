package nettools

import (
	"crypto/tls"
	"errors"
	"fmt"
	"net/http"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

type WSInfo struct {
	ID        string    `json:"id"`
	URL       string    `json:"url"`
	StartedAt time.Time `json:"startedAt"`
}

type WSEvent struct {
	Kind    string    `json:"kind"` // "open" | "message" | "close" | "error"
	Text    string    `json:"text,omitempty"`
	Binary  bool      `json:"binary,omitempty"`
	Bytes   int       `json:"bytes,omitempty"`
	Message string    `json:"message,omitempty"`
	Time    time.Time `json:"time"`
}

type wsSession struct {
	id      string
	url     string
	started time.Time
	conn    *websocket.Conn
	closed  atomic.Bool
}

func (s *wsSession) close() {
	if !s.closed.CompareAndSwap(false, true) {
		return
	}
	if s.conn != nil {
		_ = s.conn.WriteControl(
			websocket.CloseMessage,
			websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""),
			time.Now().Add(200*time.Millisecond),
		)
		_ = s.conn.Close()
	}
}

type StartWebSocketRequest struct {
	URL       string       `json:"url"`
	Headers   []HTTPHeader `json:"headers"`
	IgnoreTLS bool         `json:"ignoreTls"`
}

func (m *Manager) StartWebSocket(req StartWebSocketRequest) (WSInfo, error) {
	dialer := *websocket.DefaultDialer
	dialer.HandshakeTimeout = 15 * time.Second
	dialer.TLSClientConfig = &tls.Config{InsecureSkipVerify: req.IgnoreTLS}

	headers := http.Header{}
	for _, h := range req.Headers {
		if h.Name != "" {
			headers.Add(h.Name, h.Value)
		}
	}

	conn, _, err := dialer.Dial(req.URL, headers)
	if err != nil {
		return WSInfo{}, fmt.Errorf("dial: %w", err)
	}
	s := &wsSession{
		id:      uuid.NewString(),
		url:     req.URL,
		started: time.Now().UTC(),
		conn:    conn,
	}
	m.mu.Lock()
	m.websockets[s.id] = s
	m.mu.Unlock()

	go m.wsReadLoop(s)
	m.emit("nettools:ws:"+s.id, WSEvent{Kind: "open", Time: time.Now().UTC()})
	return WSInfo{ID: s.id, URL: s.url, StartedAt: s.started}, nil
}

func (m *Manager) StopWebSocket(id string) error {
	m.mu.Lock()
	s, ok := m.websockets[id]
	if ok {
		delete(m.websockets, id)
	}
	m.mu.Unlock()
	if !ok {
		return fmt.Errorf("websocket not found: %s", id)
	}
	s.close()
	return nil
}

func (m *Manager) SendWebSocketText(id, text string) error {
	m.mu.RLock()
	s := m.websockets[id]
	m.mu.RUnlock()
	if s == nil {
		return fmt.Errorf("websocket not found: %s", id)
	}
	if s.closed.Load() {
		return fmt.Errorf("websocket already closed")
	}
	return s.conn.WriteMessage(websocket.TextMessage, []byte(text))
}

func (m *Manager) ListWebSockets() []WSInfo {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]WSInfo, 0, len(m.websockets))
	for _, s := range m.websockets {
		out = append(out, WSInfo{ID: s.id, URL: s.url, StartedAt: s.started})
	}
	return out
}

func (m *Manager) wsReadLoop(s *wsSession) {
	defer func() {
		_ = recover()
		s.close()
		m.emit("nettools:ws:"+s.id, WSEvent{Kind: "close", Time: time.Now().UTC()})
		m.mu.Lock()
		delete(m.websockets, s.id)
		m.mu.Unlock()
	}()
	for {
		mt, data, err := s.conn.ReadMessage()
		if err != nil {
			if s.closed.Load() {
				return
			}
			if errors.Is(err, websocket.ErrCloseSent) || websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway) {
				return
			}
			m.emit("nettools:ws:"+s.id, WSEvent{
				Kind: "error", Message: err.Error(), Time: time.Now().UTC(),
			})
			return
		}
		ev := WSEvent{Kind: "message", Bytes: len(data), Time: time.Now().UTC()}
		if mt == websocket.BinaryMessage {
			ev.Binary = true
			ev.Text = fmt.Sprintf("[binary, %d bytes]", len(data))
		} else {
			ev.Text = string(data)
		}
		m.emit("nettools:ws:"+s.id, ev)
	}
}
