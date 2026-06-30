package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

type Client struct {
	baseURL  string
	apiKey   string
	workerID string
	client   *http.Client
}

type Chunk struct {
	ChunkID string `json:"chunk_id"`
	JobID   string `json:"job_id"`
	CIDR    string `json:"cidr"`
	Ports   string `json:"ports"`
	Rate    int    `json:"rate"`
}

type ScanResult struct {
	IP       string `json:"ip"`
	Port     int    `json:"port"`
	Protocol string `json:"protocol"`
}

func New(baseURL, apiKey string) *Client {
	return &Client{
		baseURL: strings.TrimRight(baseURL, "/"),
		apiKey:  apiKey,
		client:  &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) Register(name string, maxRate int) error {
	var out struct {
		WorkerID string `json:"worker_id"`
	}
	err := c.post("/api/workers/register", map[string]any{
		"name":     name,
		"api_key":  c.apiKey,
		"max_rate": maxRate,
	}, &out, false)
	if err != nil {
		return err
	}
	c.workerID = out.WorkerID
	return nil
}

func (c *Client) Heartbeat() error {
	return c.post("/api/workers/heartbeat", map[string]any{}, nil, true)
}

func (c *Client) NextChunk() (*Chunk, error) {
	var out struct {
		Chunk *Chunk `json:"chunk"`
	}
	if err := c.post("/api/workers/next-chunk", map[string]any{}, &out, true); err != nil {
		return nil, err
	}
	return out.Chunk, nil
}

func (c *Client) SubmitResults(chunk Chunk, results []ScanResult) error {
	return c.post("/api/workers/submit-results", map[string]any{
		"job_id":   chunk.JobID,
		"chunk_id": chunk.ChunkID,
		"results":  results,
	}, nil, true)
}

func (c *Client) ChunkFailed(chunk Chunk, message string) error {
	return c.post("/api/workers/chunk-failed", map[string]any{
		"chunk_id": chunk.ChunkID,
		"error":    message,
	}, nil, true)
}

func (c *Client) post(path string, body any, out any, auth bool) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequest(http.MethodPost, c.baseURL+path, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("content-type", "application/json")
	if auth {
		req.Header.Set("x-worker-id", c.workerID)
		req.Header.Set("x-api-key", c.apiKey)
	}

	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("controller returned %s for %s", resp.Status, path)
	}
	if out != nil {
		return json.NewDecoder(resp.Body).Decode(out)
	}
	return nil
}
