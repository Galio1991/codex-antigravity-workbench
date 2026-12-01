[CmdletBinding()]
param(
    [switch]$Apply,
    [string]$CodexHome,
    [string]$GeminiHome,
    [string]$NodeCommand,
    [switch]$SkipTomlCheck
)

$ErrorActionPreference = 'Stop'
$workbenchRoot = Split-Path -Parent $PSScriptRoot
if (-not $CodexHome) { $CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' } }
if (-not $GeminiHome) { $GeminiHome = if ($env:GEMINI_HOME) { $env:GEMINI_HOME } else { Join-Path $HOME '.gemini' } }
if (-not $NodeCommand) { $NodeCommand = (Get-Command node -ErrorAction Stop).Source }

$codexRule = Join-Path $CodexHome 'AGENTS.md'
$codexConfig = Join-Path $CodexHome 'config.toml'
$agyRule = Join-Path $GeminiHome 'AGENTS.md'
$agyConfig = Join-Path $GeminiHome 'config\mcp_config.json'
$serverEntry = Join-Path $workbenchRoot 'scripts\review-server.mjs'
$workbenchDoc = ($workbenchRoot -replace '\\', '/') + '/WORKBENCH.md'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$entry = @"
<!-- BEGIN PERSONAL_WORKBENCH -->
## Personal AI Workbench Entry
- At the start of each new conversation, read ``$workbenchDoc``; follow its workflow to read the project index and memory index, loading only task-relevant entries.
- On start/resume/continue, locate progress from the matching project entry; update the central project summary when finishing a stage or wrapping up. Project-specific rules and detailed logs remain authoritative.
- The global MCP server ``personal_workbench`` provides scoped second-party review by project ID; invoke it only when explicitly needed and never delegate recursively. Registering a project does not upload its files automatically.
<!-- END PERSONAL_WORKBENCH -->
"@

$nodeToml = $NodeCommand | ConvertTo-Json -Compress
$entryToml = $serverEntry | ConvertTo-Json -Compress
$rootToml = $workbenchRoot | ConvertTo-Json -Compress

$mcp = @"
# BEGIN PERSONAL_WORKBENCH
[mcp_servers.personal_workbench]
command = $nodeToml
args = [$entryToml]
cwd = $rootToml
enabled = true
required = false
enabled_tools = ['review_health', 'review_packet']
default_tools_approval_mode = 'prompt'
startup_timeout_sec = 25
tool_timeout_sec = 210

[mcp_servers.personal_workbench.env]
WORKBENCH_CALLER = 'codex'
# END PERSONAL_WORKBENCH
"@

function Merge-ManagedBlock($existing, $block, $start, $end) {
    $pattern = '(?s)' + [regex]::Escape($start) + '.*?' + [regex]::Escape($end)
    if ($existing.Contains($start)) {
        if (-not $existing.Contains($end)) { throw 'Incomplete existing managed block; refusing to overwrite' }
        return [regex]::Replace($existing, $pattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($match) $block })
    }
    if ([string]::IsNullOrWhiteSpace($existing)) { return $block + "`r`n" }
    return $existing.TrimEnd() + "`r`n`r`n" + $block + "`r`n"
}

function Read-Optional($filePath) {
    if (Test-Path -LiteralPath $filePath -PathType Leaf) { return [IO.File]::ReadAllText($filePath) }
    return ''
}

function Test-TomlWithPython($filePath) {
    $script = 'import pathlib,sys,tomllib; tomllib.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8-sig"))'
    foreach ($candidate in @(
        @{ Cmd = 'python'; Args = @('-c', $script, $filePath) },
        @{ Cmd = 'py'; Args = @('-3', '-c', $script, $filePath) }
    )) {
        $cmd = Get-Command $candidate.Cmd -ErrorAction SilentlyContinue
        if (-not $cmd) { continue }
        $output = & $cmd.Source @($candidate.Args) 2>&1
        if ($LASTEXITCODE -eq 0) { return $true }
        $joined = ($output | Out-String)
        if ($joined -match 'No module named.*tomllib') { continue }
        throw "Prospective Codex config is invalid TOML; no targets have been changed: $joined"
    }
    throw 'Python 3.11+ (with tomllib) was not found in PATH to validate config.toml. Install Python 3.11+ or pass -SkipTomlCheck after inspecting preview.'
}

$oldCodexRule = Read-Optional $codexRule
$oldAgyRule = Read-Optional $agyRule
$oldCodexConfig = Read-Optional $codexConfig
if ($oldCodexConfig.Contains('[mcp_servers.personal_workbench]') -and -not $oldCodexConfig.Contains('# BEGIN PERSONAL_WORKBENCH')) {
    throw 'Existing personal_workbench server is not managed by this installer'
}
$oldAgyConfig = Read-Optional $agyConfig
if ([string]::IsNullOrWhiteSpace($oldAgyConfig)) { $agyObject = [pscustomobject]@{} }
else { $agyObject = $oldAgyConfig | ConvertFrom-Json }
if ($null -eq $agyObject -or $agyObject -is [array]) { throw 'Antigravity MCP config is not an object' }
if (-not $agyObject.PSObject.Properties['mcpServers']) {
    $agyObject | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{})
}
if ($null -eq $agyObject.mcpServers -or $agyObject.mcpServers -is [array]) { throw 'Invalid MCP server map' }
if ($agyObject.mcpServers.PSObject.Properties['personal_workbench']) {
    $existing = $agyObject.mcpServers.personal_workbench
    if ($existing.args -notcontains $serverEntry) { throw 'Existing Antigravity personal_workbench is not this installation' }
}
$agyServer = [pscustomobject]@{
    command = $NodeCommand
    args = @($serverEntry)
    env = [pscustomobject]@{ WORKBENCH_CALLER = 'antigravity' }
    enabledTools = @('review_health', 'review_packet')
    timeoutSeconds = 210
    disabled = $false
}
$agyObject.mcpServers | Add-Member -NotePropertyName personal_workbench -NotePropertyValue $agyServer -Force

$changes = @(
    @{ Path = $codexRule; Content = (Merge-ManagedBlock $oldCodexRule $entry '<!-- BEGIN PERSONAL_WORKBENCH -->' '<!-- END PERSONAL_WORKBENCH -->') },
    @{ Path = $agyRule; Content = (Merge-ManagedBlock $oldAgyRule $entry '<!-- BEGIN PERSONAL_WORKBENCH -->' '<!-- END PERSONAL_WORKBENCH -->') },
    @{ Path = $codexConfig; Content = (Merge-ManagedBlock $oldCodexConfig $mcp '# BEGIN PERSONAL_WORKBENCH' '# END PERSONAL_WORKBENCH') },
    @{ Path = $agyConfig; Content = ($agyObject | ConvertTo-Json -Depth 100) }
)

if (-not $Apply) {
    [pscustomobject]@{
        Mode = 'preview'
        WorkbenchRoot = $workbenchRoot
        CodexHome = $CodexHome
        GeminiHome = $GeminiHome
        Targets = @($changes | ForEach-Object { $_.Path })
        Server = 'personal_workbench'
        ExistingRulesPreserved = $true
    } | ConvertTo-Json -Depth 4
    return
}

$backupDirectory = Join-Path $workbenchRoot ('.local\installation\' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$manifest = @()
foreach ($change in $changes) {
    $existed = Test-Path -LiteralPath $change.Path -PathType Leaf
    $backup = Join-Path $backupDirectory (([string]$manifest.Count) + '.original')
    $beforeHash = $null
    if ($existed) {
        Copy-Item -LiteralPath $change.Path -Destination $backup
        $beforeHash = (Get-FileHash -LiteralPath $change.Path -Algorithm SHA256).Hash
    }
    $manifest += [pscustomobject]@{ Path = $change.Path; Existed = $existed; Backup = $backup; BeforeHash = $beforeHash; AfterHash = $null }
}

[IO.File]::WriteAllText((Join-Path $backupDirectory 'manifest.json'), ($manifest | ConvertTo-Json -Depth 5), $utf8)
if (-not $SkipTomlCheck) {
    $validationFile = Join-Path $backupDirectory 'prospective-config.toml'
    [IO.File]::WriteAllText($validationFile, $changes[2].Content, $utf8)
    $null = Test-TomlWithPython $validationFile
}

for ($index = 0; $index -lt $changes.Count; $index++) {
    $change = $changes[$index]
    $currentHash = if (Test-Path -LiteralPath $change.Path) { (Get-FileHash -LiteralPath $change.Path -Algorithm SHA256).Hash } else { $null }
    if ($currentHash -ne $manifest[$index].BeforeHash) { throw 'Target changed after backup; stopping to preserve concurrent edits' }
    New-Item -ItemType Directory -Path (Split-Path -Parent $change.Path) -Force | Out-Null
    $temporary = $change.Path + '.workbench-' + [guid]::NewGuid().ToString('N') + '.tmp'
    [IO.File]::WriteAllText($temporary, $change.Content, $utf8)
    Move-Item -LiteralPath $temporary -Destination $change.Path -Force
    $manifest[$index].AfterHash = (Get-FileHash -LiteralPath $change.Path -Algorithm SHA256).Hash
    [IO.File]::WriteAllText((Join-Path $backupDirectory 'manifest.json'), ($manifest | ConvertTo-Json -Depth 5), $utf8)
}

[pscustomobject]@{
    Mode = 'installed'
    Server = 'personal_workbench'
    ChangedFiles = $changes.Count
    BackupManifest = (Join-Path $backupDirectory 'manifest.json')
} | ConvertTo-Json
