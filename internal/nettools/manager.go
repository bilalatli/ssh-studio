// Package nettools owns the stateful network helpers exposed under "Tools"
// in the sidebar (TCP listeners, WebSocket sessions, etc.) plus a few sync
// utilities (HTTP request, DNS lookup, port listing, key fingerprint).
//
// The Manager is responsible for cleaning up every long-lived goroutine on
// app shutdown so that closing the window never leaves orphan listeners or
// open sockets behind. Hook ShutdownAll into the Wails OnShutdown chain.
package nettools

import (
	"context"
	"sync"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type Manager struct {
	mu  sync.RWMutex
	ctx context.Context

	listeners  map[string]*tcpListener
	websockets map[string]*wsSession
}

func NewManager() *Manager {
	return &Manager{
		listeners:  map[string]*tcpListener{},
		websockets: map[string]*wsSession{},
	}
}

func (m *Manager) SetContext(ctx context.Context) {
	m.mu.Lock()
	m.ctx = ctx
	m.mu.Unlock()
}

func (m *Manager) emit(event string, payload any) {
	m.mu.RLock()
	ctx := m.ctx
	m.mu.RUnlock()
	if ctx == nil {
		return
	}
	wruntime.EventsEmit(ctx, event, payload)
}

// ShutdownAll closes every listener and WebSocket session. Idempotent — each
// session has its own atomic close guard, so repeated calls are no-ops.
func (m *Manager) ShutdownAll() {
	m.mu.Lock()
	listeners := m.listeners
	wss := m.websockets
	m.listeners = map[string]*tcpListener{}
	m.websockets = map[string]*wsSession{}
	m.mu.Unlock()

	for _, l := range listeners {
		l.close()
	}
	for _, w := range wss {
		w.close()
	}
}
