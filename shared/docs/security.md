# Security Notes

SwarmScan is built around a narrow worker contract:

- Workers authenticate with API keys.
- API keys are hashed before storage.
- Workers request structured chunks and submit structured results.
- The scanner wrapper validates CIDR, ports, and rate before running masscan.
- The worker uses `exec.CommandContext` with an argument list, not shell interpolation.
- Jobs can be paused, resumed, or cancelled from the controller.

Use SwarmScan only on networks you own or have explicit permission to test.
