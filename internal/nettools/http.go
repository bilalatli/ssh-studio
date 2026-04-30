package nettools

import (
	"crypto/tls"
	"io"
	"net/http"
	"strings"
	"time"
)

type HTTPHeader struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type HTTPRequest struct {
	Method      string       `json:"method"`
	URL         string       `json:"url"`
	Headers     []HTTPHeader `json:"headers"`
	Body        string       `json:"body"`
	TimeoutMs   int          `json:"timeoutMs"`
	IgnoreTLS   bool         `json:"ignoreTls"`
	FollowRedir bool         `json:"followRedir"`
}

type HTTPResponseDTO struct {
	Status     int          `json:"status"`
	StatusText string       `json:"statusText"`
	Headers    []HTTPHeader `json:"headers"`
	Body       string       `json:"body"`
	BodyBytes  int          `json:"bodyBytes"`
	DurationMs int          `json:"durationMs"`
	FinalURL   string       `json:"finalUrl"`
	Error      string       `json:"error,omitempty"`
}

// DoHTTP runs an HTTP request configured by the cURL Tester UI. Body is sent
// as-is (no automatic encoding) and the response body is returned as a string
// truncated at 1 MiB so a giant payload doesn't crash the renderer.
func (m *Manager) DoHTTP(req HTTPRequest) HTTPResponseDTO {
	timeout := time.Duration(req.TimeoutMs) * time.Millisecond
	if timeout <= 0 {
		timeout = 30 * time.Second
	}

	transport := &http.Transport{
		TLSClientConfig: &tls.Config{InsecureSkipVerify: req.IgnoreTLS},
	}
	client := &http.Client{
		Transport: transport,
		Timeout:   timeout,
	}
	if !req.FollowRedir {
		client.CheckRedirect = func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		}
	}

	method := strings.ToUpper(strings.TrimSpace(req.Method))
	if method == "" {
		method = "GET"
	}

	var body io.Reader
	if req.Body != "" {
		body = strings.NewReader(req.Body)
	}

	httpReq, err := http.NewRequest(method, req.URL, body)
	if err != nil {
		return HTTPResponseDTO{Error: err.Error()}
	}
	for _, h := range req.Headers {
		if h.Name == "" {
			continue
		}
		httpReq.Header.Add(h.Name, h.Value)
	}

	start := time.Now()
	resp, err := client.Do(httpReq)
	if err != nil {
		return HTTPResponseDTO{
			DurationMs: int(time.Since(start) / time.Millisecond),
			Error:      err.Error(),
		}
	}
	defer resp.Body.Close()

	const maxBody = 1 << 20 // 1 MiB
	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	truncated := len(bodyBytes) > maxBody
	if truncated {
		bodyBytes = bodyBytes[:maxBody]
	}

	headers := make([]HTTPHeader, 0, len(resp.Header))
	for k, vs := range resp.Header {
		for _, v := range vs {
			headers = append(headers, HTTPHeader{Name: k, Value: v})
		}
	}
	finalURL := req.URL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}
	bodyText := string(bodyBytes)
	if truncated {
		bodyText += "\n\n[response truncated at 1 MiB]"
	}
	return HTTPResponseDTO{
		Status:     resp.StatusCode,
		StatusText: resp.Status,
		Headers:    headers,
		Body:       bodyText,
		BodyBytes:  len(bodyBytes),
		DurationMs: int(time.Since(start) / time.Millisecond),
		FinalURL:   finalURL,
	}
}
