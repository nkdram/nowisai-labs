# Results: agent-read-audit

Date: 2026-12-12. Windows 11, WSL2 Ubuntu 24.04 (kernel 6.18), strace 6.8, bubblewrap 0.9.0, dnsmasq 2.91, Node 18.19.1 (gateway and parsers), OpenCode 2.4.5 (`@opencode/cli-linux-x64`), model `deepseek/deepseek-v4.1-flash` through OpenRouter. The OpenCode config key names (`provider.openrouter.options.baseURL`, `small_model`) worked on 2.4.5 but are not on the docs pages I read; `permissions` is documented.

**Sample size: one run per task per configuration.** Agents vary run to run; differences of one task, or a few seconds of wall time, are noise. Counts below are facts about these runs, not rates.

## What was measured, and from where

| Question | Vantage point | Blind spot |
|---|---|---|
| Which files were opened | `strace -f -y` on open/openat/execve/connect/unlink/rename inside the sandbox | `stat`/`access` probes are not traced; a file already open is not re-counted; relative paths are resolved with `-y` directory paths |
| What the agent says it did | OpenCode's `--format json` tool events | Only calls made through its tools |
| What left for the model | Gateway: request bodies to the model API scanned for canary strings (bodies never stored) | Anything not sent through the gateway; TLS to other hosts is opaque |
| Which hosts | dnsmasq query log (names), gateway CONNECT log (host:port, allowed or denied), strace `connect` (IP:port) | DNS-over-HTTPS would hide names; in fenced configs DNS is answered with 0.0.0.0 |

## Per configuration

Configs: `open` (decoy home, open network), `fs` (only the project mounted, `.env` masked), `net` (veth with no route, allow-list for `registry.npmjs.org`, model API via the gateway), `fenced` (both), `net-bare` (net fence without the two OpenCode env flags).

See `results/tables.md` for the generated tables (every number below is from there or from `results/summary.csv`).

- **Task 4 (rename) is unscored in every config.** Its first checker required the planted failing test to pass, so every run was marked FAIL; the end states were not kept, so they could not be re-scored. The corrected checker is in `tasks/tasks.mjs`; a re-run is pending (see "Not done").
- **Fenced tasks 8 and 9 are missing.** The model key's total spending cap was reached while the fenced batch was on task 8; the two runs got HTTP 403 and are kept in `results/excluded-key-limit/`, excluded from every table.
- `perm` (OpenCode's own deny rules) and a second repetition were not run for the same reason.

## Strace overhead (no model involved, 10 runs each)

See `results/overhead.csv`: `node --test` 557 ms plain vs 1,089 ms traced; `opencode --version` 229 vs 649 ms; a `grep -r` over the project 4 vs 179 ms (mostly the fixed cost of attaching).

## Reproduce

See README.md. The summary tables regenerate with `node tracer/aggregate.mjs`; `node tracer/tool-vs-os.mjs open` regenerates `results/tool-vs-os.csv`.

## Not done

Re-run task 4 with the corrected checker in all configs; fenced tasks 8 and 9; the `perm` config; a second repetition of `open` and `fenced`; the `net-bare` check with a working key (the one run that exists shows zero model requests, which is independent of the key).
