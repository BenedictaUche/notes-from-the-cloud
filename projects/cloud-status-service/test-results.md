# Test Results: Cloud Status Monitoring Service

## 1. Test Environment

| Property | Details |
|---|---|
| Cloud platform | AWS |
| Compute service | Amazon EC2 |
| Operating system | Amazon Linux 2 |
| Service manager | systemd 219 |
| Project | Cloud Status Monitoring Service |

## 2. Test Summary

The following tests were performed to verify the behaviour of the custom systemd service.

| Test | Expected behaviour | Observed result | Status |
|---|---|---|---|
| Bash syntax validation | Script passes without syntax errors | `bash -n cloud-status.sh` returned no errors after correcting the script formatting | Passed |
| Manual script execution | Script prints hostname and timestamp every 30 seconds | Status messages appeared at the expected intervals | Passed |
| Service startup | systemd starts the custom service | Service entered `active (running)` state | Passed |
| Process inspection | Service process can be identified | `pgrep -af cloud-status.sh` returned the running script process | Passed |
| Log collection | Service output is recorded in the system journal | `journalctl` displayed timestamped status messages at 30-second intervals | Passed |
| Unexpected process termination | systemd detects failure and restarts the service | Service restarted successfully after its main process was terminated with SIGKILL | Passed |
| Intentional service shutdown | Service remains stopped after an administrator stops it | `systemctl is-active cloud-status` returned `inactive`, including after waiting | Passed |
| Manual service startup | Service can be started again after being stopped | Service was successfully started | Passed |
| Manual service restart | systemd stops and starts the service again | Restart command completed successfully and service returned to its running state | Passed |
| Automatic startup after reboot | Service starts automatically after the EC2 instance reboots | Not tested | Not tested |

## 3. Detailed Observations

### Script execution

The Bash script initially had a formatting issue that caused a syntax error near `done`.

The problem was resolved by correcting the line breaks and ensuring that the `while` loop, `do`, and `done` statements were properly structured.

After the correction:

- `bash -n cloud-status.sh` completed without reporting errors.
- The script executed successfully.
- The hostname and timestamp appeared every 30 seconds.
- The manually running script was interrupted with `Ctrl + C`.

### Service startup and monitoring

The custom service was successfully loaded by systemd and started.

The service status showed:

```text
Active: active (running)
```

The process inspection command also confirmed that the Bash script was running under systemd.

The service's output was available through `journalctl`, confirming that systemd was collecting its standard output.

### Automatic recovery

To test the restart policy, the service's main process was deliberately terminated using SIGKILL.

The service recovered successfully, demonstrating that the configured `Restart=on-failure` policy worked.

### Intentional shutdown

The service was stopped using:

```bash
sudo systemctl stop cloud-status
```

The command:

```bash
systemctl is-active cloud-status
```

returned:

```text
inactive
```

The check was repeated after waiting, and the service remained inactive.

This confirmed that an intentional shutdown did not trigger the automatic recovery policy.

### Manual restart

The service was started again and subsequently restarted using `systemctl restart`.

It returned to the running state successfully.

## 4. Final Configuration Observations

The service was configured with the following important directives:

| Directive | Configuration | Purpose |
|---|---|---|
| `Type` | `simple` | Runs the specified process directly |
| `User` | `ec2-user` | Runs the service under the ec2-user account |
| `WorkingDirectory` | `/home/ec2-user/cloud-status-service` | Sets the service's working directory |
| `ExecStart` | Path to `cloud-status.sh` | Specifies the command systemd executes |
| `Restart` | `on-failure` | Restarts the service after an unexpected failure |
| `RestartSec` | `5` | Waits five seconds before attempting a restart |
| `WantedBy` | `multi-user.target` | Defines the boot target associated with enabling the service |

The service was also confirmed to be enabled using:

```bash
systemctl is-enabled cloud-status
```

The command returned:

```text
enabled
```

However, an actual EC2 reboot test was not performed. Automatic startup after reboot is therefore configured but not independently verified.

## 5. Project Outcome

The project successfully demonstrated how to move a Bash script from manual terminal execution into a system-managed Linux service.

It provided practical experience with:

- Writing and validating Bash scripts.
- Understanding the relationship between processes and services.
- Creating and configuring systemd unit files.
- Managing service lifecycles.
- Configuring automatic recovery.
- Inspecting service processes.
- Collecting and analysing service logs with journald.

The project also demonstrated an important operational distinction: a service can be configured to recover from unexpected failures without restarting when an administrator intentionally stops it.

## 6. Possible Improvements

The project could be extended by:

- Testing automatic startup after an EC2 reboot.
- Adding more meaningful system health checks, such as disk and memory usage.
- Implementing structured logging.
- Adding failure notifications.
- Monitoring multiple services from a single script.
- Introducing a more comprehensive health-check and alerting mechanism.
