import { create } from 'zustand'
import {
  App,
  type ListenerEvent,
  type ListenerInfo,
  type WSEvent,
  type WSInfo,
} from '@/lib/api'
import { EventsOn } from '../../wailsjs/runtime/runtime'

// Per-tool sub-stores live under one Zustand store so views remount cleanly
// (state survives navigating away) and each tool can subscribe to just the
// slice it cares about.

export interface ListenerEntry {
  info: ListenerInfo
  events: ListenerEvent[]
}

export interface WSEntry {
  info: WSInfo
  events: WSEvent[]
}

interface ToolsState {
  listeners: Record<string, ListenerEntry>
  websockets: Record<string, WSEntry>

  registerListener: (info: ListenerInfo) => void
  removeListener: (id: string) => void
  appendListenerEvent: (id: string, ev: ListenerEvent) => void

  registerWebSocket: (info: WSInfo) => void
  removeWebSocket: (id: string) => void
  appendWSEvent: (id: string, ev: WSEvent) => void

  hydrate: () => Promise<void>
}

const MAX_EVENTS_PER_SESSION = 1000

export const useToolsStore = create<ToolsState>((set, get) => ({
  listeners: {},
  websockets: {},

  registerListener(info) {
    set((s) => ({
      listeners: {
        ...s.listeners,
        [info.id]: { info, events: s.listeners[info.id]?.events ?? [] },
      },
    }))
    installListenerSubscription(info.id)
  },
  removeListener(id) {
    set((s) => {
      const next = { ...s.listeners }
      delete next[id]
      return { listeners: next }
    })
  },
  appendListenerEvent(id, ev) {
    set((s) => {
      const cur = s.listeners[id]
      if (!cur) return {}
      const events = [...cur.events, ev].slice(-MAX_EVENTS_PER_SESSION)
      return { listeners: { ...s.listeners, [id]: { ...cur, events } } }
    })
  },

  registerWebSocket(info) {
    set((s) => ({
      websockets: {
        ...s.websockets,
        [info.id]: { info, events: s.websockets[info.id]?.events ?? [] },
      },
    }))
    installWSSubscription(info.id)
  },
  removeWebSocket(id) {
    set((s) => {
      const next = { ...s.websockets }
      delete next[id]
      return { websockets: next }
    })
  },
  appendWSEvent(id, ev) {
    set((s) => {
      const cur = s.websockets[id]
      if (!cur) return {}
      const events = [...cur.events, ev].slice(-MAX_EVENTS_PER_SESSION)
      return { websockets: { ...s.websockets, [id]: { ...cur, events } } }
    })
  },

  async hydrate() {
    try {
      const ls = await App.ListTCPListeners()
      const wss = await App.ListWebSockets()
      ls?.forEach((info) => get().registerListener(info))
      wss?.forEach((info) => get().registerWebSocket(info))
    } catch {
      // ignore — manager may not be ready yet
    }
  },
}))

const installedListeners = new Set<string>()
function installListenerSubscription(id: string) {
  if (installedListeners.has(id)) return
  installedListeners.add(id)
  EventsOn(`nettools:listener:${id}`, (ev: ListenerEvent) => {
    useToolsStore.getState().appendListenerEvent(id, ev)
    if (ev.kind === 'close' && !ev.connId) {
      // Listener-level close — drop entry once a moment passes so the user
      // sees the final event before it disappears.
      setTimeout(() => useToolsStore.getState().removeListener(id), 150)
    }
  })
}

const installedWS = new Set<string>()
function installWSSubscription(id: string) {
  if (installedWS.has(id)) return
  installedWS.add(id)
  EventsOn(`nettools:ws:${id}`, (ev: WSEvent) => {
    useToolsStore.getState().appendWSEvent(id, ev)
    if (ev.kind === 'close') {
      setTimeout(() => useToolsStore.getState().removeWebSocket(id), 150)
    }
  })
}
