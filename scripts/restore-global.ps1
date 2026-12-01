[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Manifest,
    [switch]$Apply,
    [string]$CodexHome,
    [string]$GeminiHome
)

$ErrorActionPreference = 'Stop'
$workbenchRoot = Split-Path -Parent $PSScriptRoot
if (-not $CodexHome) { $CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' } }
if (-not $GeminiHome) { $GeminiHome = if ($env:GEMINI_HOME) { $env:GEMINI_HOME } else { Join-Path $HOME '.gemini' } }

$installationRoot = (Join-Path $workbenchRoot '.local\installation') + '\'
$manifestPath = (Resolve-Path -LiteralPath $Manifest).ProviderPath
if (-not $manifestPath.StartsWith($installationRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Manifest must be from this workbench installation directory'
}

$entries = @([IO.File]::ReadAllText($manifestPath) | ConvertFrom-Json)
$backupDirectory = Split-Path -Parent $manifestPath
$permitted = @(
    (Join-Path $CodexHome 'AGENTS.md'),
    (Join-Path $CodexHome 'config.toml'),
    (Join-Path $GeminiHome 'AGENTS.md'),
    (Join-Path $GeminiHome 'config\mcp_config.json')
)

foreach ($entry in $entries) {
    if ($permitted -notcontains $entry.Path -or
        -not ([IO.Path]::GetFullPath($entry.Backup)).StartsWith($backupDirectory + '\', [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Manifest has an unexpected target or backup path'
    }
    $currentHash = if (Test-Path -LiteralPath $entry.Path -PathType Leaf) {
        (Get-FileHash -LiteralPath $entry.Path -Algorithm SHA256).Hash
    } else { $null }
    if ($null -eq $entry.AfterHash) {
        if ($currentHash -ne $entry.BeforeHash) { throw 'An unfinished-install target changed; inspect manually' }
        continue
    }
    if ($currentHash -ne $entry.AfterHash) { throw 'Target has changed since installation; refusing to overwrite later edits' }
    if ($entry.Existed -and (Get-FileHash -LiteralPath $entry.Backup -Algorithm SHA256).Hash -ne $entry.BeforeHash) {
        throw 'Backup hash mismatch; refusing restoration'
    }
}

if (-not $Apply) {
    [pscustomobject]@{
        Mode = 'preview-restore'
        Targets = @($entries | ForEach-Object { $_.Path })
        LaterChangesProtected = $true
    } | ConvertTo-Json
    return
}

foreach ($entry in $entries) {
    if ($null -eq $entry.AfterHash) { continue }
    if ($entry.Existed) {
        $temporary = $entry.Path + '.restore-' + [guid]::NewGuid().ToString('N') + '.tmp'
        Copy-Item -LiteralPath $entry.Backup -Destination $temporary
        Move-Item -LiteralPath $temporary -Destination $entry.Path -Force
    } else {
        # These four targets were explicitly checked above; no recursive move or deletion.
        $archive = Join-Path $backupDirectory ((Split-Path -Leaf $entry.Path) + '.created-' + [guid]::NewGuid().ToString('N'))
        Move-Item -LiteralPath $entry.Path -Destination $archive
    }
}

Write-Output 'Restored the original global files. Start new app sessions to reload them.'
