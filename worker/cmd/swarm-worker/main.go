package main

import (
	"log"

	"github.com/swarmscan/swarmscan/worker/internal/api"
	"github.com/swarmscan/swarmscan/worker/internal/config"
	"github.com/swarmscan/swarmscan/worker/internal/runner"
	"github.com/swarmscan/swarmscan/worker/internal/scanner"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("load config: %v", err)
	}
	if cfg.APIKey == "" {
		log.Fatal("API_KEY or api_key is required")
	}

	client := api.New(cfg.ControllerURL, cfg.APIKey)
	if err := client.Register(cfg.WorkerName, cfg.MaxRate); err != nil {
		log.Fatalf("register worker: %v", err)
	}

	r := runner.Runner{
		Client:  client,
		Scanner: scanner.Masscan{Path: cfg.MasscanPath},
	}
	if err := r.Run(); err != nil {
		log.Fatalf("run worker: %v", err)
	}
}
