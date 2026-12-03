# Cloud Status Monitoring Service

## Overview

This project demonstrates how to create and manage a custom Linux service using Bash and systemd on an Amazon Linux 2 EC2 instance.

The service runs a Bash script continuously, printing the instance hostname and the current timestamp every 30 seconds. Instead of manually running the script in a terminal, systemd manages its lifecycle, monitors its execution, and automatically restarts it if it exits unexpectedly.

## Project Objectives

- Create a Bash script that runs continuously.
- Understand how systemd manages background services.
- Configure a custom systemd unit file.
- Start, stop, restart, and inspect a Linux service.
- Configure automatic recovery after unexpected failures.
- Inspect service output and events using journald.
- Understand the difference between enabling a service and starting it.

## Environment

- **Cloud platform:** AWS
- **Compute:** Amazon EC2
- **Operating system:** Amazon Linux 2
- **Init and service manager:** systemd
- **Scripting language:** Bash

## Project Structure

```text
cloud-status-service/
├── cloud-status.sh
├── cloud-status.service
├── README.md
├── commands.md
└── test-results.md
```

## How It Works

The `cloud-status.sh` script runs an infinite loop. Every 30 seconds, it prints a status message containing the EC2 instance hostname and current timestamp.

The `cloud-status.service` unit file tells systemd how to run and manage the script.

The service is configured with `Restart=on-failure`, which instructs systemd to restart it when it terminates unexpectedly. A five-second delay is configured before a restart attempt.

The service's standard output is captured by systemd's journal, making it possible to inspect the status messages using `journalctl`.

## Running the Service

Reload systemd's unit configuration:

```bash
sudo systemctl daemon-reload
```

Start the service:

```bash
sudo systemctl start cloud-status
```

Check its status:

```bash
sudo systemctl status cloud-status
```

Enable automatic startup during boot:

```bash
sudo systemctl enable cloud-status
```

View recent logs:

```bash
sudo journalctl -u cloud-status -n 20 --no-pager
```

## Key Concepts Demonstrated

- Bash scripting and infinite loops
- Linux processes and background execution
- systemd service management
- Unit files and service configuration
- Automatic process recovery
- Service logging with journald
- Service startup configuration

## Testing

The project includes tests for service startup, unexpected process failure, automatic recovery, intentional shutdown, and manual restart.

See [test-results.md](./test-results.md) for the observed results and [commands.md](./commands.md) for the commands used throughout the implementation.

## Learning Outcome

This project provided practical experience moving a script from manual terminal execution to a system-managed service. It also demonstrated how Linux service managers help keep applications running and make their behaviour easier to monitor and troubleshoot.
