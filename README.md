中文 | [English](README.en.md)

# Codex + Antigravity 个人 AI 工作台模板

Windows 下 **OpenAI Codex** 与 **Google Antigravity** 共用的个人工作台模板与按需双向代码审查工具（MCP `personal_workbench`）。规则、精选记忆、项目路径索引、任务交接模板与独立审查服务集中维护；你的实际代码、学习笔记与业务项目保留在原路径，不强行搬入单一仓库。

---

## 文档导航

| 文档 | 说明 |
|---|---|
| [完整使用文档（中文）](docs/USAGE.md) | 环境初始化、可自定义路径的全局安装、项目登记、日常接手、独立审查参数与排查 |
| [Full Usage Guide (English)](docs/USAGE.en.md) | Complete English guide for bootstrap, portable installation, handoffs, scoped review, and troubleshooting |
| [共同约定](WORKBENCH.md) | Codex 与 Antigravity 共同遵守的入口规则、交接规范与隐私边界 |
| [项目索引](projects/INDEX.md) | 由 `projects/registry.json` 自动生成的项目入口表 |
| [记忆索引](memory/MEMORY.md) | 跨项目、跨对话复用的长期协作偏好与范围约束 |
| [任务交接模板](templates/task-handoff.md) | 复杂或跨工具任务使用的标准交接记录模板 |
| [第三方模块出处](vendor/antigravity-bridge/PROVENANCE.md) | 第三方 AGY CLI 桥接代码来源、固定提交、MIT 许可与本地补丁说明 |

---

## 核心特性与目录结构

- **开箱即用的模板仓库**：零私人路径与历史包袱，`install-global.ps1`、`restore-global.ps1` 与 `doctor.mjs` 均支持自定义 `-CodexHome` / `-GeminiHome`（或环境变量 `CODEX_HOME` / `GEMINI_HOME`）并默认自动探测本机路径。
- **统一入口与跨工具接手**：两边全局 `AGENTS.md` 引导新对话读取 [WORKBENCH.md](WORKBENCH.md)、[projects/INDEX.md](projects/INDEX.md) 与 [memory/MEMORY.md](memory/MEMORY.md)，用“开工 / 接手 / 继续 / 收工”衔接工作。
- **按需双向独立审查（MCP `personal_workbench`）**：只暴露 `review_health` 与 `review_packet` 两个工具。Codex 调用时自动路由至 Antigravity 审查，Antigravity 调用时自动路由至 Codex 审查；仅向审查者发送显式选定的文件、可选 Git `HEAD` 差异和调用方报告的验证摘要，禁止审查方自行修改文件、执行命令或递归派工。
- **安全备份与无损撤回**：`install-global.ps1 -Apply` 写入前逐文件备份并记录 SHA256 清单，支持 `restore-global.ps1` 预览与恢复。

```text
codex-antigravity-workbench/
├── AGENTS.md                  # 工作台根目录入口说明
├── WORKBENCH.md               # 双工具共同工作约定
├── LICENSE                    # 根目录 MIT 开源许可
├── package.json               # Node ESM 脚本与 MCP SDK / Zod 依赖
├── runtime.example.json       # 运行时路径示例（bootstrap.ps1 会生成本地 gitignored runtime.json）
├── docs/                      # 中英双语完整使用文档（USAGE.md / USAGE.en.md）
├── projects/                  # registry.json（主清单）与自动生成的 INDEX.md
├── memory/                    # 精选长期记忆索引与示例条目
├── logs/                      # 各项目状态摘要
├── templates/                 # 复杂/跨工具任务交接模板
├── lib/                       # 索引渲染、文件证据校验、Git diff 与验证摘要封装
├── scripts/                   # MCP 服务端、资料包准备、doctor、索引生成、bootstrap 与全局安装/撤回
├── vendor/antigravity-bridge/ # 裁剪与补丁后的第三方 AGY CLI 桥接模块及 LICENSE / PROVENANCE
├── examples/review-demo/      # 独立的双向审查验证样例与测试
└── test/                      # 离线单元测试与双向 MCP 协议集成测试（11 项）
```

---

## 快速开始

详细参数、路径自定义方式与排查请阅读 **[完整使用文档](docs/USAGE.md)**。

### 环境要求
- **操作系统**：Windows + PowerShell
- **Node.js**：22 或后续兼容版本
- **OpenAI Codex CLI**：本机可用的 `codex` 命令
- **Google Antigravity CLI**：`agy` `1.5.18`（未预装时由 `scripts/bootstrap.ps1` 自动下载并校验官方 SHA512；已有时可通过 `-ExistingAgy` 复用）
- **Python 3.11+（可选，推荐）**：用于在 `install-global.ps1 -Apply` 写入 `config.toml` 前通过标准库 `tomllib` 校验语法（无 Python 时可传 `-SkipTomlCheck`）
- **Git**：使用 `--diff` 收集选定文件相对 `HEAD` 的差异时需要

### 初始化与验证
```powershell
# 1. 克隆（或点击 GitHub "Use this template"）后，安装锁定依赖并生成本地 runtime.json
powershell -NoProfile -File scripts/bootstrap.ps1

# 2. 生成项目索引表并运行离线测试（11 项中央测试 + 4 项样例测试，不调用模型）
npm.cmd run index
npm.cmd test
node --test examples/review-demo/test/pricing.test.mjs

# 3. 预览并安装全局入口与 MCP 服务（可用 -CodexHome / -GeminiHome 指定自定义目录）
powershell -NoProfile -File scripts/install-global.ps1
powershell -NoProfile -File scripts/install-global.ps1 -Apply

# 4. 静态自检，并重启 Codex 与 Antigravity 在新会话原生调用 review_health
npm.cmd run doctor
```

### 日常协作用法
1. **单方主做 + 跨工具接手**：简单任务单方直接完成并本地验证；切换工具时更新 `logs/<项目ID>.md`（复杂任务用 [任务交接模板](templates/task-handoff.md) 建 `tasks/<项目ID>/<任务ID>.md`），停止当前目录写入，然后在另一工具中说“开工 / 接手 / 继续”。
2. **一方实现 + 另一方独立审查**：先本地打包，再在任一工具中调用原生 MCP `personal_workbench/review_packet`：
   ```powershell
   node <workbench-root>/scripts/prepare-review.mjs `
     --project demo `
     --goal "检查百分数折扣的边界" `
     --file src/pricing.js --file test/pricing.test.mjs `
     --accept "100 元减 10% 后为 90 元" `
     --task discount-boundaries `
     --diff `
     --check-command "node --test test/pricing.test.mjs" `
     --check-status passed `
     --check-summary "4 tests passed"
   ```

---

## 融合的开源项目与出处（Open-Source Projects & Attribution）

本模板遵循“最小复用、明确出处、只暴露必要工具”的原则，融合了以下开源项目与依赖：

### 1. 直接纳入仓库并做本地补丁的开源代码

| 项目 | 出处与固定版本 | 许可 | 纳入位置与复用范围 | 本地修改说明 |
|---|---|---|---|---|
| **codex-antigravity-mcp-plugin** | [khanhlean/codex-antigravity-mcp-plugin](https://github.com/khanhlean/codex-antigravity-mcp-plugin)<br>Commit: `8dc29375812ad5b32c66f553334a3a0ff7e4d404` | MIT License（保留于 [vendor/antigravity-bridge/LICENSE](vendor/antigravity-bridge/LICENSE)） | 原文件 `src/agy.js` → [vendor/antigravity-bridge/agy.js](vendor/antigravity-bridge/agy.js)（出处记录见 [PROVENANCE.md](vendor/antigravity-bridge/PROVENANCE.md)）。**仅复用** AGY CLI 进程拉起、超时终止、输出截断与解析、`buildSafeChildEnv` 及 `sanitizeDiagnostic`；**未引入**原仓库的执行、授权和聊天同步模块。 | 在 4 处增加 `sessionSettings` 参数，将仅限当前审查会话的只读工具拒绝规则传递给官方 Antigravity CLI（详见 `lib/review-evidence.mjs` 与 `vendor/antigravity-bridge/agy.js`）。 |

### 2. 直接开源 npm 依赖（见 [package.json](package.json) / [package-lock.json](package-lock.json)）

| 包名 | 上游项目 | 许可 | 用途 |
|---|---|---|---|
| `@modelcontextprotocol/server` (`^2.0.0`) | [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT License | `scripts/review-server.mjs` 的 stdio MCP 服务端，提供 `review_health` 与 `review_packet` 工具 |
| `@modelcontextprotocol/client` (`^2.0.0`) | [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | MIT License | `test/workbench.test.mjs` 的离线 MCP 协议集成测试客户端 |
| `zod` (`^4.4.3`) | [colinhacks/zod](https://github.com/colinhacks/zod) | MIT License | MCP 工具输入参数 Schema 校验（`project_id`、`focus`、`timeout_seconds`） |

### 3. 外部官方 CLI（仓库未打包二进制）

- **OpenAI Codex CLI**（`codex`）：当 Antigravity 发起审查时调用，通过 `--sandbox read-only`、`--ignore-user-config`、`--ignore-rules`、`--ephemeral` 并禁用 `shell_tool`、`hooks`、`apps`、`remote_plugin`、`multi_agent`、`memories` 与 `web_search` 运行只读独立审查。
- **Google Antigravity CLI**（`agy` `1.5.18`）：当 Codex 发起审查时调用，由 `scripts/bootstrap.ps1` 从官方公开下载地址下载并校验固定 SHA512 哈希；运行时强制 `--mode=plan` 与会话级工具拒绝规则。

---

## 开源许可（License）

- 本仓库自有脚本、模板、文档与示例采用 **MIT License**，详见 [LICENSE](LICENSE)。
- `vendor/antigravity-bridge/` 中的第三方代码保留原项目 **MIT License**，详见 [vendor/antigravity-bridge/LICENSE](vendor/antigravity-bridge/LICENSE) 与 [vendor/antigravity-bridge/PROVENANCE.md](vendor/antigravity-bridge/PROVENANCE.md)。
