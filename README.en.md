[中文](README.md) | English

# Codex + Antigravity AI Workbench Template

A portable Windows **AI workbench template** and **scoped bidirectional MCP code-review server (`personal_workbench`)** shared by **OpenAI Codex** and **Google Antigravity**. Shared rules, curated memory, project index, task handoff templates, and peer review tooling live in one place while your actual codebases, notes, and personal projects stay in their original directories.

---

## Documentation Map

| Document | Description |
|---|---|
| [Full Usage Guide (English)](docs/USAGE.en.md) | Complete guide covering bootstrap, customizable global installation, project registration, handoffs, scoped review flags, and troubleshooting |
| [完整使用文档（中文）](docs/USAGE.md) | 中文完整使用说明与排查手册 |
| [Shared Rules (WORKBENCH.md)](WORKBENCH.md) | Shared entry conventions, cross-tool handoff protocol, and privacy boundaries (in Chinese) |
| [Project Index](projects/INDEX.md) | Table generated from `projects/registry.json` mapping project IDs to paths and status logs |
| [Memory Index](memory/MEMORY.md) | Reusable cross-project collaboration preferences and scope notes |
| [Task Handoff Template](templates/task-handoff.md) | Standard handoff template for multi-stage or cross-tool tasks |
| [Third-Party Provenance](vendor/antigravity-bridge/PROVENANCE.md) | Upstream repo, pinned commit, MIT license, and local patch notes for the vendored bridge |

---

## Key Features & Repository Layout

- **Ready-to-Use GitHub Template**: Zero personal data or hardcoded machine paths. `install-global.ps1`, `restore-global.ps1`, and `doctor.mjs` auto-detect defaults or accept custom `-CodexHome` / `-GeminiHome` (or `CODEX_HOME` / `GEMINI_HOME` environment variables).
- **Unified Entry & Cross-Tool Handoff**: Managed `AGENTS.md` blocks in Codex and Antigravity direct new sessions to read [WORKBENCH.md](WORKBENCH.md), [projects/INDEX.md](projects/INDEX.md), and [memory/MEMORY.md](memory/MEMORY.md) on demand.
- **Scoped Bidirectional Peer Review (MCP `personal_workbench`)**: Exposes only `review_health` and `review_packet`. Calls from Codex automatically route to Antigravity; calls from Antigravity automatically route to Codex. Reviewers receive only explicitly selected files, optional selected Git `HEAD` diffs, and caller-reported verification summaries—with file edits, shell commands, and recursive delegation disabled.
- **Reversible Global Setup**: `install-global.ps1 -Apply` creates timestamped SHA256-verified backups before mutating global files, enabling safe preview and rollback via `restore-global.ps1`.

```text
codex-antigravity-workbench/
├── AGENTS.md                  # Workbench root entry note
├── WORKBENCH.md               # Shared rules for Codex and Antigravity
├── LICENSE                    # Root MIT License
├── package.json               # Node ESM scripts and MCP SDK / Zod dependencies
├── runtime.example.json       # Sample runtime descriptor (bootstrap.ps1 generates gitignored runtime.json)
├── docs/                      # Bilingual usage guides (USAGE.md / USAGE.en.md)
├── projects/                  # registry.json (source of truth) and generated INDEX.md
├── memory/                    # Curated long-term memory index and starter notes
├── logs/                      # Per-project status summaries
├── templates/                 # Task handoff template
├── lib/                       # Index renderer, file-evidence guard, Git diff & verification helpers
├── scripts/                   # MCP server, packet builder, doctor, indexer, bootstrap, install/restore
├── vendor/antigravity-bridge/ # Trimmed & patched third-party AGY CLI bridge + LICENSE + PROVENANCE
├── examples/review-demo/      # Standalone review demo project and unit tests
└── test/                      # Offline unit & bidirectional MCP integration tests (11 tests)
```

---

## Quick Start

Read **[Full Usage Guide (English)](docs/USAGE.en.md)** for full flags, custom path options, and troubleshooting.

### Prerequisites
- **OS**: Windows + PowerShell
- **Node.js**: 22 or newer compatible release
- **OpenAI Codex CLI**: Working `codex` command in PATH
- **Google Antigravity CLI**: `agy` `1.5.18` (downloaded and SHA512-verified automatically by `scripts/bootstrap.ps1`, or reused via `-ExistingAgy`)
- **Python 3.11+ (optional, recommended)**: Used by `install-global.ps1 -Apply` to validate `config.toml` via `tomllib` before writing (or pass `-SkipTomlCheck`)
- **Git**: Required when collecting selected `HEAD` diffs via `--diff`

### Setup & Offline Verification
```powershell
# 1. After cloning (or clicking "Use this template"), install locked deps & generate local runtime.json
powershell -NoProfile -File scripts/bootstrap.ps1

# 2. Generate project index and run offline tests (11 central tests + 4 demo tests; no model calls)
npm.cmd run index
npm.cmd test
node --test examples/review-demo/test/pricing.test.mjs

# 3. Preview and install global rules & MCP registration (supports -CodexHome / -GeminiHome)
powershell -NoProfile -File scripts/install-global.ps1
powershell -NoProfile -File scripts/install-global.ps1 -Apply

# 4. Run static checks, then restart Codex & Antigravity and invoke review_health in fresh chats
npm.cmd run doctor
```

### Collaboration Workflows
1. **Single-Owner Work & Cross-Tool Handoff**: Simple tasks stay single-agent with local verification. When switching tools, update `logs/<projectId>.md` (and `tasks/<projectId>/<taskId>.md` from [templates/task-handoff.md](templates/task-handoff.md) for complex tasks), stop writing in the workspace, and resume in the other tool.
2. **On-Demand Bidirectional Review**: Prepare a read-only packet locally, then invoke native `personal_workbench/review_packet`:
   ```powershell
   node <workbench-root>/scripts/prepare-review.mjs `
     --project demo `
     --goal "Check percentage discount boundaries" `
     --file src/pricing.js --file test/pricing.test.mjs `
     --accept "100 minus 10% leaves 90" `
     --task discount-boundaries `
     --diff `
     --check-command "node --test test/pricing.test.mjs" `
     --check-status passed `
     --check-summary "4 tests passed"
   ```

---

## Integrated Open-Source Projects & Attribution

This template follows a minimal-reuse, explicit-provenance design and integrates the following open-source projects and dependencies:

### 1. Vendored & Patched Open-Source Code

| Project | Source & Pinned Commit | License | Location & Reused Scope | Local Modifications |
|---|---|---|---|---|
| **codex-antigravity-mcp-plugin** | [khanhlean/codex-antigravity-mcp-plugin](https://github.com/khanhlean/codex-antigravity-mcp-plugin)<br>Commit: `8dc29375812ad5b32c66f553334a3a0ff7e4d404` | MIT License (preserved in [vendor/antigravity-bridge/LICENSE](vendor/antigravity-bridge/LICENSE)) | Original `src/agy.js` → [vendor/antigravity-bridge/agy.js](vendor/antigravity-bridge/agy.js) (recorded in [PROVENANCE.md](vendor/antigravity-bridge/PROVENANCE.md)). Reuses **only** AGY CLI process spawning, timeout handling, output limits/parsing, `buildSafeChildEnv`, and `sanitizeDiagnostic`. Original execution, auth, and chat-sync modules are **not** included. | Added `sessionSettings` in 4 places to pass session-scoped read-only tool-denial rules to the official Antigravity CLI (see `lib/review-evidence.mjs` and `vendor/antigravity-bridge/agy.js`). |

### 2. Direct Open-Source npm Dependencies (see [package.json](package.json) / [package-lock.json](package-lock.json))

| Package | Upstream Project | License | Purpose |
|---|---|---|---|
| `@modelcontextprotocol/server` (`^2.0.0`) | [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT License | Stdio MCP server in `scripts/review-server.mjs` exposing `review_health` and `review_packet` |
| `@modelcontextprotocol/client` (`^2.0.0`) | [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT License | Offline MCP protocol integration tests in `test/workbench.test.mjs` |
| `zod` (`^4.4.3`) | [colinhacks/zod](https://github.com/colinhacks/zod) | MIT License | Input schema validation for MCP tool arguments (`project_id`, `focus`, `timeout_seconds`) |

### 3. External Official CLIs (Not Bundled in Repository)

- **OpenAI Codex CLI** (`codex`): Invoked when Antigravity requests a review, running in read-only ephemeral mode (`--sandbox read-only`, `--ignore-user-config`, `--ignore-rules`, `--ephemeral`, with `shell_tool`, `hooks`, `apps`, `remote_plugin`, `multi_agent`, `memories`, and `web_search` disabled).
- **Google Antigravity CLI** (`agy` `1.5.18`): Invoked when Codex requests a review; downloaded from Google's official public storage URL with SHA512 verification by `scripts/bootstrap.ps1`, and executed with `--mode=plan` and session-level tool deny rules.

---

## License

- Repository-authored scripts, templates, documentation, and demo tests are licensed under the **MIT License** ([LICENSE](LICENSE)).
- Third-party vendored code in `vendor/antigravity-bridge/` remains under its upstream **MIT License** ([vendor/antigravity-bridge/LICENSE](vendor/antigravity-bridge/LICENSE); provenance in [vendor/antigravity-bridge/PROVENANCE.md](vendor/antigravity-bridge/PROVENANCE.md)).
