package wailsapi

import "ssh-studio/internal/nettools"

func (a *App) StartTCPListener(req nettools.StartListenerRequest) (nettools.ListenerInfo, error) {
	return a.NetTools.StartTCPListener(req)
}
func (a *App) StopTCPListener(id string) error           { return a.NetTools.StopListener(id) }
func (a *App) ListTCPListeners() []nettools.ListenerInfo { return a.NetTools.ListListeners() }

func (a *App) RunTCPProbe(req nettools.ProbeRequest) nettools.ProbeResult {
	return a.NetTools.TCPProbe(req)
}

func (a *App) RunHTTPRequest(req nettools.HTTPRequest) nettools.HTTPResponseDTO {
	return a.NetTools.DoHTTP(req)
}

func (a *App) ListLocalPorts() ([]nettools.LocalPort, error) {
	return a.NetTools.ListLocalPorts()
}

func (a *App) ComputeKeyFingerprint(req nettools.FingerprintRequest) nettools.FingerprintResult {
	return a.NetTools.ComputeFingerprint(req)
}

func (a *App) RunDNSLookup(req nettools.DNSRequest) nettools.DNSResult {
	return a.NetTools.DNSLookup(req)
}

func (a *App) StartWebSocket(req nettools.StartWebSocketRequest) (nettools.WSInfo, error) {
	return a.NetTools.StartWebSocket(req)
}
func (a *App) StopWebSocket(id string) error           { return a.NetTools.StopWebSocket(id) }
func (a *App) SendWebSocketText(id, text string) error { return a.NetTools.SendWebSocketText(id, text) }
func (a *App) ListWebSockets() []nettools.WSInfo       { return a.NetTools.ListWebSockets() }
