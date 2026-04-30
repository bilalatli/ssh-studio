// Re-export of Wails-generated bindings under a stable import path so the
// rest of the app does not depend on the on-disk layout of `wailsjs/`.
export * as App from '../../wailsjs/go/wailsapi/App'
export { wailsapi as Models } from '../../wailsjs/go/models'

import {
  wailsapi as Models,
  terminalmgr as TermModels,
  termprofile as ProfileModels,
  sshscan as ScanModels,
  nettools as NetModels,
} from '../../wailsjs/go/models'
export type WorkspaceInfo = Models.WorkspaceInfo
export type AppConfigDTO = Models.AppConfigDTO
export type HostDTO = Models.HostDTO
export type OptionDTO = Models.OptionDTO
export type WorkspaceConfigDTO = Models.WorkspaceConfigDTO
export type KeyEntryDTO = Models.KeyEntryDTO
export type KeygenRequest = Models.KeygenRequest
export type KeygenResult = Models.KeygenResult
export type ConnectionTestResult = Models.ConnectionTestResult
export type KnownHostsDTO = Models.KnownHostsDTO
export type DashboardStats = ScanModels.Stats
export type MigrationPlan = ScanModels.Plan
export type ExternalHost = ScanModels.ExternalHost
export type OpenTerminalRequest = Models.OpenTerminalRequest
export type SessionInfo = TermModels.SessionInfo
export type SshSessionInfo = TermModels.SshSessionInfo
export type SshTarget = TermModels.SshTarget
export type TerminalProfile = ProfileModels.Profile
export type TerminalTheme = ProfileModels.Theme
export type DetectedShell = ProfileModels.DetectedShell
export type ListenerInfo = NetModels.ListenerInfo
export type ProbeRequest = NetModels.ProbeRequest
export type ProbeResult = NetModels.ProbeResult
export type HTTPHeader = NetModels.HTTPHeader
export type HTTPRequestDTO = NetModels.HTTPRequest
export type HTTPResponseDTO = NetModels.HTTPResponseDTO
export type LocalPort = NetModels.LocalPort
export type WSInfo = NetModels.WSInfo
export type FingerprintRequest = NetModels.FingerprintRequest
export type FingerprintResult = NetModels.FingerprintResult
export type DNSRequest = NetModels.DNSRequest
export type DNSResult = NetModels.DNSResult
export type DNSRecord = NetModels.DNSRecord

// Event payloads — Wails only emits these as runtime events (no binding
// return type), so we mirror the Go structs by hand.
export interface ListenerEvent {
  kind: 'accept' | 'data' | 'close' | 'error'
  connId?: string
  remote?: string
  text?: string
  bytes?: number
  message?: string
  time: string
}
export interface WSEvent {
  kind: 'open' | 'message' | 'close' | 'error'
  text?: string
  binary?: boolean
  bytes?: number
  message?: string
  time: string
}
