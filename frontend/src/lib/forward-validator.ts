// Validates SSH-style forwarding specs the way OpenSSH parses them, so the
// host form can refuse a save before the user hits "ssh: Bad forwarding
// specification" at runtime. Loose enough to accept absolute Unix-socket
// paths, but strict enough to require a host:port pair on the destination of
// LocalForward / RemoteForward — that mistake is the most common one.

export type ForwardKind = 'local' | 'remote' | 'dynamic'

export interface ForwardLineError {
  line: number // 1-based
  text: string // raw line content
  message: string
}

export function validateForwardBlock(
  text: string,
  kind: ForwardKind,
): ForwardLineError[] {
  const errors: ForwardLineError[] = []
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line) return
    const msg = validateForwardLine(line, kind)
    if (msg) errors.push({ line: i + 1, text: line, message: msg })
  })
  return errors
}

export function validateForwardLine(line: string, kind: ForwardKind): string | null {
  const parts = line.split(/\s+/).filter(Boolean)

  if (kind === 'dynamic') {
    if (parts.length !== 1) {
      return `DynamicForward expects a single '[bind_address:]port' value`
    }
    return checkBindPort(parts[0])
  }

  if (parts.length !== 2) {
    return kind === 'local'
      ? `LocalForward expects two values: '[bind:]local-port  host:remote-port'`
      : `RemoteForward expects two values: '[bind:]remote-port  host:local-port'`
  }
  const srcErr = checkBindPort(parts[0])
  if (srcErr) return `Source: ${srcErr}`
  const dstErr = checkHostPort(parts[1], kind)
  if (dstErr) return `Target: ${dstErr}`
  return null
}

function checkBindPort(s: string): string | null {
  // Unix-domain socket path is also valid for the source on newer OpenSSH.
  if (s.startsWith('/')) return null

  const colonIdx = s.lastIndexOf(':')
  const portStr = colonIdx >= 0 ? s.slice(colonIdx + 1) : s
  if (!/^\d+$/.test(portStr)) return `'${s}' is not a valid '[bind:]port'`
  const port = parseInt(portStr, 10)
  if (port < 0 || port > 65535) return `'${s}' port out of range`
  return null
}

function checkHostPort(s: string, kind: ForwardKind): string | null {
  if (s.startsWith('/')) return null // unix-domain socket destination
  if (!s.includes(':')) {
    const example = kind === 'remote' ? `localhost:${s}` : `127.0.0.1:${s}`
    return `'${s}' must include host (e.g. ${example})`
  }
  const colonIdx = s.lastIndexOf(':')
  const host = s.slice(0, colonIdx)
  const portStr = s.slice(colonIdx + 1)
  if (!host) return `'${s}' missing host`
  if (!/^\d+$/.test(portStr)) return `'${s}' port is not a number`
  const port = parseInt(portStr, 10)
  if (port < 0 || port > 65535) return `'${s}' port out of range`
  return null
}
