package scanner

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/netip"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

type Result struct {
	IP       string
	Port     int
	Protocol string
}

type Masscan struct {
	Path    string
	Timeout time.Duration
}

type rawResult struct {
	IP    string `json:"ip"`
	Ports []struct {
		Port  int    `json:"port"`
		Proto string `json:"proto"`
	} `json:"ports"`
}

func (m Masscan) Run(cidr, ports string, rate int) ([]Result, error) {
	if _, err := netip.ParsePrefix(cidr); err != nil {
		return nil, fmt.Errorf("invalid cidr: %w", err)
	}
	if err := validatePorts(ports); err != nil {
		return nil, err
	}
	if rate <= 0 {
		return nil, fmt.Errorf("rate must be positive")
	}

	timeout := m.Timeout
	if timeout == 0 {
		timeout = 30 * time.Minute
	}
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, m.Path, cidr, "-p"+ports, "--rate", strconv.Itoa(rate), "-oJ", "-")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	output, err := cmd.Output()
	if ctx.Err() == context.DeadlineExceeded {
		return nil, fmt.Errorf("masscan timed out")
	}
	if err != nil {
		return nil, fmt.Errorf("masscan failed: %w: %s", err, strings.TrimSpace(stderr.String()))
	}

	var raw []rawResult
	if err := json.Unmarshal(output, &raw); err != nil {
		return nil, fmt.Errorf("parse masscan json: %w", err)
	}

	results := make([]Result, 0)
	for _, item := range raw {
		for _, port := range item.Ports {
			results = append(results, Result{
				IP:       item.IP,
				Port:     port.Port,
				Protocol: port.Proto,
			})
		}
	}
	return results, nil
}

func validatePorts(ports string) error {
	parts := strings.Split(ports, ",")
	if len(parts) == 0 {
		return fmt.Errorf("ports required")
	}
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			return fmt.Errorf("empty port")
		}
		rangeParts := strings.Split(part, "-")
		if len(rangeParts) > 2 {
			return fmt.Errorf("invalid port %q", part)
		}
		values := make([]int, 0, len(rangeParts))
		for _, value := range rangeParts {
			parsed, err := strconv.Atoi(value)
			if err != nil || parsed < 1 || parsed > 65535 {
				return fmt.Errorf("invalid port %q", part)
			}
			values = append(values, parsed)
		}
		if len(values) == 2 && values[0] > values[1] {
			return fmt.Errorf("invalid port range %q", part)
		}
	}
	return nil
}
