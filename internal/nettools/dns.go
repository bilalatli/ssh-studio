package nettools

import (
	"context"
	"net"
	"strings"
	"time"
)

type DNSRequest struct {
	Name string `json:"name"`
	Type string `json:"type"` // "A" | "AAAA" | "CNAME" | "MX" | "TXT" | "NS"
}

type DNSRecord struct {
	Type  string `json:"type"`
	Value string `json:"value"`
}

type DNSResult struct {
	Records []DNSRecord `json:"records"`
	Error   string      `json:"error,omitempty"`
}

// DNSLookup resolves the requested record type using the system resolver.
// "A"/"AAAA" both fall through to LookupIP; we filter by family afterwards.
func (m *Manager) DNSLookup(req DNSRequest) DNSResult {
	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()

	name := strings.TrimSpace(req.Name)
	if name == "" {
		return DNSResult{Error: "name is empty"}
	}
	resolver := net.DefaultResolver

	t := strings.ToUpper(req.Type)
	empty := DNSResult{Records: []DNSRecord{}}
	switch t {
	case "", "A":
		ips, err := resolver.LookupIP(ctx, "ip4", name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		out := empty
		for _, ip := range ips {
			out.Records = append(out.Records, DNSRecord{Type: "A", Value: ip.String()})
		}
		return out
	case "AAAA":
		ips, err := resolver.LookupIP(ctx, "ip6", name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		out := empty
		for _, ip := range ips {
			out.Records = append(out.Records, DNSRecord{Type: "AAAA", Value: ip.String()})
		}
		return out
	case "CNAME":
		c, err := resolver.LookupCNAME(ctx, name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		return DNSResult{Records: []DNSRecord{{Type: "CNAME", Value: c}}}
	case "MX":
		mxs, err := resolver.LookupMX(ctx, name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		out := empty
		for _, mx := range mxs {
			out.Records = append(out.Records, DNSRecord{Type: "MX", Value: mx.Host})
		}
		return out
	case "TXT":
		txts, err := resolver.LookupTXT(ctx, name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		out := empty
		for _, txt := range txts {
			out.Records = append(out.Records, DNSRecord{Type: "TXT", Value: txt})
		}
		return out
	case "NS":
		nss, err := resolver.LookupNS(ctx, name)
		if err != nil {
			return DNSResult{Error: err.Error()}
		}
		out := empty
		for _, ns := range nss {
			out.Records = append(out.Records, DNSRecord{Type: "NS", Value: ns.Host})
		}
		return out
	default:
		return DNSResult{Error: "unsupported type: " + req.Type}
	}
}
