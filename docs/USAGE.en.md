[中文](USAGE.md) | English | [Back to README](../README.en.md)

# Full Usage Guide

This guide covers bootstrapping `codex-antigravity-workbench`, registering your projects, coordinating cross-tool handoffs and on-demand peer reviews between **OpenAI Codex** and **Google Antigravity**, and performing maintenance, rollback, and troubleshooting on Windows.

---

## 1. Prerequisites & Local Bootstrap

### Requirements
- **OS**: Windows + PowerShell
- **Node.js**: 22 or newer compatible release (`node` and `npm.cmd` available)
- **OpenAI Codex CLI**: Working `codex` command in `PATH`
- **Google Antigravity CLI**: `agy` `1.5.18` (downloaded and SHA512-verified automatically if absent)
- **Python 3.11+ (optional, recommended)**: Used by `install-global.ps1 -Apply` to validate `config.toml` via `tomllib`
- **Git**: Required when collecting selected `HEAD` diffs with `--diff`

### Initialize Local Runtime
Run from the workbench root:

```powershell
powershell -NoProfile -File scripts/bootstrap.ps1
```

This script modifies only local runtime state (**it never touches global configs or external projects**):
1. Runs `npm.cmd ci --ignore-scripts --no-audit --no-fund` to install locked dependencies from `package-lock.json`.
2. Checks `.local\bin\agy\agy.exe`; if missing, downloads Antigravity CLI `1.5.18` from Google's official URL and verifies its pinned SHA512 digest.
3. Resolves `node`, `codex`, `agy`, and `./vendor/antigravity-bridge` into a gitignored `runtime.json`.

Optional flags:
- `-ExistingAgy "<full-path>"`: Reuse an existing matching `agy.exe` binary (still verified against the pinned SHA512 checksum) instead of downloading.
- `-CodexPath "<full-path>"`: Explicitly specify `codex.exe` if `codex` is neither in `PATH` nor under `%LOCALAPPDATA%\OpenAI\Codex\bin`.
- `-SkipDependencies`: Skip `npm ci` and only verify/download the CLI and refresh `runtime.json`.

### Offline Verification (No Model Calls)
```powershell
npm.cmd run index
npm.cmd test
node --test examples/review-demo/test/pricing.test.mjs
```
- `npm.cmd test` runs the 11 central unit and MCP protocol tests under `test/`.
- `examples/review-demo/test/pricing.test.mjs` runs the 4 demo target tests.

---

## 2. Global Installation & Desktop Verification

### Preview and Apply Global Entry
`scripts/install-global.ps1` inserts managed `PERSONAL_WORKBENCH` blocks into Codex and Antigravity global rules and MCP configs while preserving your existing rules and other MCP servers.

Default target discovery order:
- Codex home: `-CodexHome` parameter → `$env:CODEX_HOME` → `$HOME\.codex`
- Antigravity home: `-GeminiHome` parameter → `$env:GEMINI_HOME` → `$HOME\.gemini`
- Node binary: `-NodeCommand` parameter → `Get-Command node`

```powershell
# Step 1: Preview target files and resolved directories (read-only)
powershell -NoProfile -File scripts/install-global.ps1

# Step 2: Apply (pass -CodexHome / -GeminiHome if using non-default directories)
powershell -NoProfile -File scripts/install-global.ps1 -Apply
```

Other flags:
- `-GeminiHome "<path>"`: Override `.gemini` directory.
- `-NodeCommand "<path>"`: Override the `node.exe` binary path written into MCP configs.
- `-SkipTomlCheck`: Skip the `tomllib` syntax check if Python 3.11+ is not installed (inspect the preview carefully before using).

### Static Health Check
```powershell
npm.cmd run doctor
```
Verifies index consistency against `projects/registry.json`, existence of all registered project directories and logs, validity of `runtime.json` binaries, and presence of all four global config entries. (If you installed with custom `CODEX_HOME` or `GEMINI_HOME`, set those environment variables in the current shell before running `doctor`.)

### Verify Native MCP in Both Desktop Apps
Running sessions do not reload newly registered MCP servers automatically. Restart both Codex and Antigravity, start a fresh conversation in each, and call `personal_workbench/review_health` (never calls a model):
- **From Codex**: `ok: true`, `caller: "codex"`, `defaultReviewer: "antigravity"`, `profile: "personal-workbench"`.
- **From Antigravity**: `ok: true`, `caller: "antigravity"`, `defaultReviewer: "codex"`, `profile: "personal-workbench"`.
- Both should report `packetFeatures`: `["selected-git-diff", "caller-reported-verification", "task-id"]`.

---

## 3. Project Registration & Index Maintenance

`projects/registry.json` is the single source of truth for registered projects. **Never hand-edit the table in `projects/INDEX.md`.**

1. Add or update entries in `projects/registry.json`:
   - `id`: Unique identifier matching `/^[a-z][a-z0-9-]{0,40}$/`.
   - `name`: Display name.
   - `path`: Absolute project path (or `.` / `./...` inside the workbench).
   - `log`: Relative path to the status summary inside the workbench (e.g., `logs/<id>.md`; ensure the file exists).
   - `notes`: Scope and boundary notes.
2. Regenerate `projects/INDEX.md` and check consistency:
   ```powershell
   npm.cmd run index
   npm.cmd run index:check
   ```

---

## 4. Collaboration Mode 1: Single-Owner Work & Cross-Tool Handoff

Default to single-agent execution: **simple tasks are completed and verified locally by one tool without invoking the other model.**

### Starting or Resuming Work
Start a conversation in a registered project and ask to start/resume (“开工”, “接手”, or “继续”). Following [WORKBENCH.md](../WORKBENCH.md), the agent reads:
1. [WORKBENCH.md](../WORKBENCH.md), [projects/INDEX.md](../projects/INDEX.md), and [memory/MEMORY.md](../memory/MEMORY.md) (opening only relevant entries);
2. The top summary in `logs/<projectId>.md`, plus any linked task handoff or existing project log;
3. The project's own rules (`AGENTS.md`) and current files, then summarizes the goal, current state, unverified items, and next step.

### Simple vs. Multi-Stage / Cross-Tool Tasks
- **Simple tasks**: Update only the top summary and append one substantive stage record in `logs/<projectId>.md`.
- **Complex or cross-tool tasks**: Link the project's native log if it already has equivalent handoff details; otherwise create `tasks/<projectId>/<taskId>.md` from [templates/task-handoff.md](../templates/task-handoff.md) and link it from `logs/<projectId>.md`.

### Handing Off & Concurrency Rules
- **Before switching tools**: Update the summary and handoff (goal, edited files, exact verification commands/results, remaining work, next action), then **stop writing to that working directory**.
- **Single-writer rule**: Only one tool may write to a given working directory at a time. Use separate `git worktree` checkouts if both tools must edit the same Git repository concurrently.

---

## 5. Collaboration Mode 2: On-Demand Bidirectional Review

Use independent review for complex bugs, cross-module changes, or high-rework-cost decisions. The reviewer sees only explicitly packaged evidence and **cannot inspect disk, edit files, run commands, or spawn subagents**.

### Step 1: Prepare a Local Review Packet (No Model Call)

```powershell
node <workbench-root>/scripts/prepare-review.mjs `
  --project <project-id> `
  --goal "<review goal>" `
  --file "<relative/path/1>" --file "<relative/path/2>" `
  --accept "<acceptance criterion>" `
  --task <task-id> `
  --diff `
  --check-command "<actual command run>" `
  --check-status passed `
  --check-summary "<actual result summary>"
```

#### CLI Flag Reference
| Flag | Required | Constraints & Behavior |
|---|---|---|
| `--project <ID>` | Yes | Registered ID in `projects/registry.json` (`^[a-z][a-z0-9-]{0,40}$`) |
| `--goal "<text>"` | Yes | Non-empty string, max 10,000 characters |
| `--file "<path>"` | Yes | Repeatable; 1–20 unique relative paths using forward slashes (`/`) |
| `--accept "<text>"` | Recommended | Repeatable acceptance criteria; emits a warning if omitted |
| `--task <id>` | No | Task identifier (`^[a-z][a-z0-9-]{0,60}$`), propagated to packet and receipt |
| `--diff` | No | Collects `git diff` from `HEAD` to the working tree (including staged changes) for the selected existing files only; lists untracked files in `filesWithoutIndexEntry`. Omit if the project has no Git `HEAD`. |
| `--check-command` / `--check-status` / `--check-summary` | Grouped optional | All three must be supplied together; status must be `passed`, `failed`, or `not_run`. The script **does not execute commands**; omitted checks are recorded as `not_provided`. |

#### Security Guardrails & Size Limits
- **Size limits**: `<= 100 KB` per source file, `<= 60 KB` for selected Git diff, `<= 180 KB` for total `packet.json`.
- **Format & path safety**: UTF-8 text only; symlinks, path traversal, and binary files are rejected.
- **Excluded paths**: Rejects `.git`, `.codex`, `.agents`, `.gemini`, `.collaboration`, `.local`, `.sandbox-secrets`, and `node_modules` segments, as well as `.env*`, `auth.json`, `credentials.json`, `.credentials.json`, `token.json`, `config.toml`, `*.config.toml`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*`, and `id_ed25519*`.
- **Manual review still required**: Filename rules cannot detect secrets embedded inside ordinary source files or old diff lines—always inspect selected contents before sending.

### Step 2: Invoke the Native Review Tool

Call `personal_workbench/review_packet` with:
- `project_id` (required): Registered project ID
- `focus` (optional, max 2,000 chars): Specific question or boundary to inspect
- `timeout_seconds` (optional, 10–180, default 120): Timeout budget

(For local CLI debugging, `node scripts/run-review.mjs <project-id>` runs with the default `WORKBENCH_CALLER=codex`.)

### Step 3: Verify Findings & Fix Locally

- Each invocation writes a receipt under `.local/receipts/<project-id>/<timestamp>-<uuid>.json` with `ok`, `status`, `response`, `usage`, `packetSha256`, `selectedSourcesUnchanged`, and optional `taskId`.
- Verify reported findings against the real code, fix locally, and re-run actual tests. Simple verified fixes do not require a second model review.

#### Operational Constraints
- **One active packet per project**: Do not overwrite `.local/reviews/<project-id>/packet.json` while a review is in flight.
- **Frozen baseline**: `review_packet` checks source SHA256 hashes, verification structure, and selected Git state both before and after the peer call (`Stale or altered review packet` / `Stale or altered Git evidence` on mismatch).
- **No recursive delegation**: Reviewers run read-only with tool/command/network/subagent capabilities disabled.

---

## 6. Maintenance, Content Audit & Safe Rollback

- **Pre-push content audit**:
  ```powershell
  node scripts/check-backup.mjs
  ```
  Scans tracked and unignored files for private keys, GitHub tokens, `sk-` API keys, credentials in URLs, binaries, and files over 1 MB.
- **Codex CLI upgrades**: When desktop updates move the `codex.exe` path, re-run `scripts/bootstrap.ps1 -SkipDependencies -ExistingAgy .\.local\bin\agy\agy.exe` to refresh `runtime.json`.
- **Rollback global install**:
  ```powershell
  # Preview first (refuses to overwrite if target files changed after installation)
  powershell -NoProfile -File scripts/restore-global.ps1 -Manifest "<workbench>\.local\installation\<dir>\manifest.json"
  # Apply restore (pass the same -CodexHome / -GeminiHome flags if customized during install)
  powershell -NoProfile -File scripts/restore-global.ps1 -Manifest "<workbench>\.local\installation\<dir>\manifest.json" -Apply
  ```

---

## 7. Troubleshooting

| Symptom / Error | Cause & Resolution |
|---|---|
| `Stale or altered review packet` / `Stale or altered Git evidence` | Selected files or Git `HEAD` changed after packet generation. Re-run `prepare-review.mjs` before calling `review_packet`. |
| `Project is not registered` | Project ID missing from `projects/registry.json`. Register it and run `npm.cmd run index`. |
| `review_health` shows `codex` or `agy` as `"unavailable"` | Local `runtime.json` is missing or a CLI binary path moved. Re-run `scripts/bootstrap.ps1`. |
| `Python 3.11+ (with tomllib) was not found` | Install Python 3.11+ or pass `-SkipTomlCheck` after reviewing `install-global.ps1` preview output. |
| First Antigravity CLI run asks for authentication | Run `.\.local\bin\agy\agy.exe` directly in your local terminal and complete official sign-in yourself. Never store credentials in workbench files. |
| `personal_workbench` missing in desktop session | Run `npm.cmd run doctor`, verify `CODEX_HOME` / `GEMINI_HOME` match your installed location, and **restart** the desktop app. |
