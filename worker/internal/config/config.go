package config

import (
	"os"
	"strconv"

	"gopkg.in/yaml.v3"
)

type Config struct {
	ControllerURL string `yaml:"controller_url"`
	WorkerName    string `yaml:"worker_name"`
	APIKey        string `yaml:"api_key"`
	MaxRate       int    `yaml:"max_rate"`
	MasscanPath   string `yaml:"masscan_path"`
}

func Load() (Config, error) {
	cfg := Config{
		ControllerURL: "http://localhost:3000",
		WorkerName:    "swarm-worker",
		MaxRate:       10000,
		MasscanPath:   "/usr/bin/masscan",
	}

	if data, err := os.ReadFile("config.yml"); err == nil {
		if err := yaml.Unmarshal(data, &cfg); err != nil {
			return cfg, err
		}
	}

	cfg.ControllerURL = envString("CONTROLLER_URL", cfg.ControllerURL)
	cfg.WorkerName = envString("WORKER_NAME", cfg.WorkerName)
	cfg.APIKey = envString("API_KEY", cfg.APIKey)
	cfg.MasscanPath = envString("MASSCAN_PATH", cfg.MasscanPath)
	cfg.MaxRate = envInt("MAX_RATE", cfg.MaxRate)
	return cfg, nil
}

func envString(name, fallback string) string {
	value := os.Getenv(name)
	if value == "" {
		return fallback
	}
	return value
}

func envInt(name string, fallback int) int {
	value := os.Getenv(name)
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}
