中文 | [English](USAGE.en.md) | [返回 README](../README.md)

# 完整使用文档

本手册介绍如何在 Windows 上初始化 `codex-antigravity-workbench`、登记你的真实项目、在 **OpenAI Codex** 与 **Google Antigravity** 之间完成跨工具接手与按需独立审查，以及日常维护、安全撤回与常见问题排查。

---

## 1. 前置条件与本地初始化

### 环境要求
- **操作系统**：Windows + PowerShell
- **Node.js**：22 或后续兼容版本（`node`、`npm.cmd` 可用）
- **OpenAI Codex CLI**：`codex` 命令已在 `PATH` 中可用
- **Google Antigravity CLI**：`agy` `1.5.18`（若本机未下载，初始化脚本会自动获取并校验官方 SHA512）
- **Python 3.11+（可选，推荐）**：用于 `install-global.ps1 -Apply` 写入 `config.toml` 前做 TOML 语法预校验
- **Git**：使用 `--diff` 收集选定文件相对 `HEAD` 的差异时需要

### 运行初始化脚本
在工作台根目录执行：

```powershell
powershell -NoProfile -File scripts/bootstrap.ps1
```

该脚本只初始化本地运行环境（**不会改动全局配置或任何外部项目**）：
1. 运行 `npm.cmd ci --ignore-scripts --no-audit --no-fund`，按 `package-lock.json` 安装锁定依赖。
2. 检查 `.local\bin\agy\agy.exe`；若不存在，则从 Google 官方地址下载 Antigravity CLI `1.5.18` 并核对固定 SHA512 哈希。
3. 解析本机 `node`、`codex`、`agy` 与 `./vendor/antigravity-bridge`，生成被 `.gitignore` 忽略的 `runtime.json`。

可选参数：
- `-ExistingAgy "<完整路径>"`：复用本机已有的同版本 `agy.exe`（仍会校验 SHA512），避免重复下载。
- `-CodexPath "<完整路径>"`：当 `codex` 不在 `PATH` 且未安装于默认 `%LOCALAPPDATA%\OpenAI\Codex\bin` 时显式指定 `codex.exe`。
- `-SkipDependencies`：跳过 `npm ci`，仅校验/下载 CLI 并更新 `runtime.json`。

### 离线测试（不调用模型）
```powershell
npm.cmd run index
npm.cmd test
node --test examples/review-demo/test/pricing.test.mjs
```
- `npm.cmd test` 运行 `test/` 下 11 项离线测试（项目范围限制、哈希与 Git 基线校验、Codex 只读参数、mock 审查、双向 MCP 工具目录）。
- `examples/review-demo/test/pricing.test.mjs` 运行 4 项内置示例测试。

---

## 2. 全局安装与双桌面验收

### 预览与写入全局入口
`scripts/install-global.ps1` 会向 Codex 与 Antigravity 的全局规则和全局 MCP 配置写入受控标记块（`PERSONAL_WORKBENCH`），同时保留原有规则与既有 MCP 服务。

默认定位顺序：
- Codex 主目录：`-CodexHome` 参数 → `$env:CODEX_HOME` → `$HOME\.codex`
- Antigravity 主目录：`-GeminiHome` 参数 → `$env:GEMINI_HOME` → `$HOME\.gemini`
- Node 可执行文件：`-NodeCommand` 参数 → `Get-Command node`

```powershell
# 第一步：仅预览目标文件与探测到的目录（只读，不改任何文件）
powershell -NoProfile -File scripts/install-global.ps1

# 第二步：如需自定义目录（例如 Codex 数据在 D 盘），可显式传参预览与安装
powershell -NoProfile -File scripts/install-global.ps1 -CodexHome "D:\CodexHome" -Apply
```

其他常用参数：
- `-GeminiHome "<path>"`：指定非默认的 `.gemini` 目录。
- `-NodeCommand "<path>"`：指定特定 `node.exe` 路径。
- `-SkipTomlCheck`：若本机未安装 Python 3.11+，在仔细检查预览内容后可加此参数跳过 `tomllib` 预检。

### 静态自检
```powershell
npm.cmd run doctor
```
检查项目索引一致性、已登记项目目录与日志是否存在、`runtime.json` 中 `node`/`codex`/`agy` 路径是否有效，以及两边全局入口与 MCP 配置是否完整（若使用了自定义 `CODEX_HOME` / `GEMINI_HOME`，运行前在当前终端设置对应环境变量）。

### 双桌面原生健康检查
全局配置更新后，**已打开的对话不会自动重载 MCP 工具**。请重启 Codex 与 Antigravity，在两边各开一个新对话并调用原生 `personal_workbench/review_health`（不调用模型）：
- **Codex 侧**：`ok: true`、`caller: "codex"`、`defaultReviewer: "antigravity"`、`profile: "personal-workbench"`。
- **Antigravity 侧**：`ok: true`、`caller: "antigravity"`、`defaultReviewer: "codex"`、`profile: "personal-workbench"`。
- 两边 `packetFeatures` 均应包含：`["selected-git-diff", "caller-reported-verification", "task-id"]`。

---

## 3. 项目登记与索引维护

`projects/registry.json` 是项目清单的唯一数据源，**不要手改 `projects/INDEX.md` 的表格**。

1. 编辑 `projects/registry.json`，加入你的真实项目：
   - `id`：匹配 `/^[a-z][a-z0-9-]{0,40}$/`（小写字母开头，可含数字与 `-`），不得重复。
   - `name`：显示名称。
   - `path`：项目绝对路径（或工作台内 `.` / `./...` 相对路径）。
   - `log`：相对工作台根目录的状态摘要文件（如 `logs/<项目ID>.md`），并确保该文件已创建。
   - `notes`：项目范围与注意事项说明。
2. 生成阅读索引并检查漂移：
   ```powershell
   npm.cmd run index
   npm.cmd run index:check
   ```

---

## 4. 日常协作模式一：单方开工与跨工具接手

默认优先单方完成：**简单任务由当前工具独立实现并本地验证，不需要调用第二方模型。**

### 开工 / 接手 / 继续
在任意已登记项目目录新开对话时，直接输入“开工”、“接手”或“继续”。AI 会按 [WORKBENCH.md](../WORKBENCH.md) 读取：
1. [WORKBENCH.md](../WORKBENCH.md)、[projects/INDEX.md](../projects/INDEX.md) 与 [memory/MEMORY.md](../memory/MEMORY.md)（只打开相关记忆）；
2. 对应项目的 `logs/<项目ID>.md` 顶部摘要，以及摘要挂载的任务交接或原项目详细日志；
3. 原项目自身规则（如 `AGENTS.md`）与当前文件，简述目标、已知进度、未核实事项与下一步。

### 简单任务 vs 复杂 / 跨工具任务
- **简单任务**：只在 `logs/<项目ID>.md` 更新顶部摘要并追加一条阶段记录。
- **复杂、多阶段或跨工具任务**：项目已有详细日志时直接链接；否则参考 [task-handoff.md](../templates/task-handoff.md) 在 `tasks/<项目ID>/<任务ID>.md` 建短交接，并在 `logs/<项目ID>.md` 顶部链接。

### 切换工具与并发写入边界
- **交接前**：交出方更新摘要与交接记录（目标、已改文件、真实执行的验证命令与结果、剩余项、下一步），然后**停止对该目录写入**。
- **单写方原则**：**同一工作目录同一时间只允许一个写入方。** 若需 Codex 与 Antigravity 并行修改同一个 Git 仓库，各自使用独立 `git worktree`。

---

## 5. 日常协作模式二：按需双向独立审查

面对复杂缺陷、跨模块改动或高返工成本的决策时，可调用第二方独立审查。审查者只能看到显式打包的证据，**不能读盘、改文件、跑命令或再派工**。

### 第一步：本地准备审查资料包（不调用模型）

```powershell
node <workbench-root>/scripts/prepare-review.mjs `
  --project <项目ID> `
  --goal "<审查目标>" `
  --file "<相对路径1>" --file "<相对路径2>" `
  --accept "<验收标准>" `
  --task <任务ID> `
  --diff `
  --check-command "<真实执行过的验证命令>" `
  --check-status passed `
  --check-summary "<真实输出摘要>"
```

#### 参数说明
| 参数 | 必填 | 规则与说明 |
|---|---|---|
| `--project <ID>` | 是 | 必须已登记在 `projects/registry.json` 中（`^[a-z][a-z0-9-]{0,40}$`） |
| `--goal "<text>"` | 是 | 非空字符串，不超过 10,000 字符 |
| `--file "<path>"` | 是 | 可重复传参；1–20 个不重复的相对路径，必须使用 `/` 分隔符 |
| `--accept "<text>"` | 推荐 | 可重复传参写明验收标准；省略时会输出提醒 |
| `--task <id>` | 否 | 关联任务 ID（`^[a-z][a-z0-9-]{0,60}$`），随同写入资料包与回执 |
| `--diff` | 否 | 附带所选现存文件从 `HEAD` 到当前工作树的差异（含暂存改动）；未追踪新文件列在 `filesWithoutIndexEntry` 中，不收集未选文件、已删除文件与二进制文件；无 Git `HEAD` 时请省略 |
| `--check-command` / `--check-status` / `--check-summary` | 成组选填 | 三项必须同时提供；状态仅支持 `passed`、`failed` 或 `not_run`。脚本**不会替你执行命令**，未提供时记为 `not_provided` |

#### 安全护栏与体积上限
- **体积上限**：单文件 `<= 100 KB`，选定 Git 差异 `<= 60 KB`，总 `packet.json` `<= 180 KB`。
- **格式与链接限制**：仅允许 UTF-8 文本；拒绝符号链接、路径越界与二进制文件。
- **自动排除**：自动拒绝 `.git`、`.codex`、`.agents`、`.gemini`、`.collaboration`、`.local`、`.sandbox-secrets`、`node_modules` 目录下的文件，以及 `.env*`、`auth.json`、`credentials.json`、`.credentials.json`、`token.json`、`config.toml`、`*.config.toml`、`*.pem`、`*.key`、`*.p12`、`*.pfx`、`id_rsa*`、`id_ed25519*`。
- **发送前人工确认**：文件名过滤无法检测普通源码或 `--diff` 旧文本中直接硬编码的密钥，打包前仍需确认内容无敏感信息。

### 第二步：调用独立审查

在对话中调用原生 MCP 工具 `personal_workbench/review_packet`：
- `project_id`（必填）：已登记的项目 ID
- `focus`（可选，最长 2,000 字符）：需要重点关注的边界或问题
- `timeout_seconds`（可选，10–180，默认 120）：审查超时秒数

（也可在命令行调试审查路由：`node scripts/run-review.mjs <项目ID>`。）

### 第三步：核实意见并本地修复

- 回执保存在 `.local/receipts/<项目ID>/<时间戳>-<随机ID>.json`，包含 `ok`、`status`、`response`、`usage`、`packetSha256`、`selectedSourcesUnchanged` 及可选 `taskId`。
- 实现者核实意见后在本地修复并**重跑真实测试**。简单修复直接本地验证即可，无需重复再审。

#### 运行约束
- **单项目单资料包**：审查期间不要修改或覆盖 `.local/reviews/<项目ID>/packet.json`。
- **基线冻结**：`review_packet` 执行前后都会校验文件哈希、验证字段和 Git 基线；期间若有变动，会直接拒绝（`Stale or altered review packet` / `Stale or altered Git evidence`）。
- **禁止递归派工**：审查方运行在只读受限模式，禁止调起第三方模型或工具。

---

## 6. 维护、内容检查与安全撤回

- **提交前内容检查**：
  ```powershell
  node scripts/check-backup.mjs
  ```
  检查待提交与未忽略文件是否误含私钥、GitHub token、`sk-` API key、URL 凭据、二进制或超过 1 MB 的文件。
- **Codex 升级后的路径更新**：若桌面端更新导致 `review_health` 报 `codex: "unavailable"`，运行 `scripts/bootstrap.ps1 -SkipDependencies -ExistingAgy .\.local\bin\agy\agy.exe` 刷新 `runtime.json`。
- **安全撤回全局安装**：
  ```powershell
  # 先预览（要求四份全局文件在安装后未被手工改写）
  powershell -NoProfile -File scripts/restore-global.ps1 -Manifest "<工作台>\.local\installation\<目录>\manifest.json"
  # 确认后恢复（如安装时使用了自定义 -CodexHome / -GeminiHome，恢复时传入相同参数）
  powershell -NoProfile -File scripts/restore-global.ps1 -Manifest "<工作台>\.local\installation\<目录>\manifest.json" -Apply
  ```

---

## 7. 常见问题与排查

| 现象 / 报错 | 原因与处理 |
|---|---|
| `Stale or altered review packet` / `Stale or altered Git evidence` | 生成资料包后修改了所选文件或 Git `HEAD`。重新运行 `prepare-review.mjs` 后再调用 `review_packet`。 |
| `Project is not registered` | 目标项目未写入 `projects/registry.json`。登记后运行 `npm.cmd run index`。 |
| `review_health` 中 `codex` 或 `agy` 显示 `"unavailable"` | 本地 `runtime.json` 尚未生成或二进制路径失效。重新运行 `scripts/bootstrap.ps1`。 |
| `Python 3.11+ (with tomllib) was not found` | 安装脚本未找到带 `tomllib` 的 Python。安装 Python 3.11+ 或在预览确认后传 `-SkipTomlCheck`。 |
| 首次调用 Antigravity CLI 提示未登录 | 在终端直接运行 `.\.local\bin\agy\agy.exe`，由本人完成官方登录与信任确认后退出。不要把账号凭据写进文件或发给模型。 |
| 桌面会话看不到 `personal_workbench` | 运行 `npm.cmd run doctor` 检查全局配置路径是否一致，并**重启**对应桌面应用后新建会话。 |
