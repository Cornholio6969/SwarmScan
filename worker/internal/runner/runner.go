package runner

import (
	"log"
	"time"

	"github.com/swarmscan/swarmscan/worker/internal/api"
	"github.com/swarmscan/swarmscan/worker/internal/scanner"
)

type Runner struct {
	Client  *api.Client
	Scanner scanner.Masscan
}

func (r Runner) Run() error {
	if err := r.Client.Heartbeat(); err != nil {
		return err
	}

	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for range ticker.C {
			if err := r.Client.Heartbeat(); err != nil {
				log.Printf("heartbeat failed: %v", err)
			}
		}
	}()

	for {
		chunk, err := r.Client.NextChunk()
		if err != nil {
			log.Printf("next chunk failed: %v", err)
			time.Sleep(5 * time.Second)
			continue
		}
		if chunk == nil {
			time.Sleep(5 * time.Second)
			continue
		}

		log.Printf("scanning chunk=%s cidr=%s ports=%s rate=%d", chunk.ChunkID, chunk.CIDR, chunk.Ports, chunk.Rate)
		scanResults, err := r.Scanner.Run(chunk.CIDR, chunk.Ports, chunk.Rate)
		if err != nil {
			log.Printf("scan failed chunk=%s: %v", chunk.ChunkID, err)
			_ = r.Client.ChunkFailed(*chunk, err.Error())
			continue
		}

		results := make([]api.ScanResult, 0, len(scanResults))
		for _, result := range scanResults {
			results = append(results, api.ScanResult{IP: result.IP, Port: result.Port, Protocol: result.Protocol})
		}
		if err := r.Client.SubmitResults(*chunk, results); err != nil {
			log.Printf("submit results failed chunk=%s: %v", chunk.ChunkID, err)
			_ = r.Client.ChunkFailed(*chunk, err.Error())
			continue
		}
		log.Printf("completed chunk=%s results=%d", chunk.ChunkID, len(results))
	}
}
