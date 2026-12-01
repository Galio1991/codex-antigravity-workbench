[CmdletBinding()]
param([string]$ExistingAgy, [string]$CodexPath, [switch]$SkipDependencies)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$nodePath = (Get-Command node -ErrorAction Stop).Source
if ($CodexPath) {
    $resolvedCodex = (Resolve-Path -LiteralPath $CodexPath -ErrorAction Stop).ProviderPath
} else {
    $codexCmd = Get-Command codex -ErrorAction SilentlyContinue
    if ($codexCmd) {
        $resolvedCodex = $codexCmd.Source
    } else {
        $detected = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'OpenAI\Codex\bin') -Filter 'codex.exe' -Recurse -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if (-not $detected) { throw 'Codex CLI was not found in PATH or %LOCALAPPDATA%\OpenAI\Codex\bin. Pass -CodexPath.' }
        $resolvedCodex = $detected.FullName
    }
}
$codexPath = $resolvedCodex
$utf8 = New-Object System.Text.UTF8Encoding($false)
if (-not $SkipDependencies) {
    Push-Location $root
    try {
        & npm.cmd ci --ignore-scripts --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
    } finally { Pop-Location }
}
$expected = '53605db7013dfed51e8c416d51e0c17a3b5ad0750c13da5669954ba4a281318746be0cf8cde2b256cfdb4bfbdade4badad1a0503931f8458416184549afa06b6'
$target = Join-Path $root '.local\bin\agy\agy.exe'
if ($ExistingAgy) { $target = (Resolve-Path -LiteralPath $ExistingAgy).ProviderPath }
if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
    if ($ExistingAgy) { throw 'Specified existing CLI is unavailable' }
    New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
    $url = 'https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.18-6386224290725888/windows-x64/cli_windows_x64.exe'
    & curl.exe --fail --location --silent --show-error --max-time 180 $url --output $target
    if ($LASTEXITCODE -ne 0) { throw 'Official CLI download failed' }
}
if ((Get-FileHash -LiteralPath $target -Algorithm SHA512).Hash -ne $expected) { throw 'CLI checksum mismatch' }
$runtime = [ordered]@{node=$nodePath;codex=$codexPath;agy=$target;source=(Join-Path $root 'vendor\antigravity-bridge');sourceCommit='8dc29375812ad5b32c66f553334a3a0ff7e4d404'}
[IO.File]::WriteAllText((Join-Path $root 'runtime.json'), ($runtime | ConvertTo-Json) + "`n", $utf8)
Write-Output 'Local runtime ready; global configuration and original project directories were not modified.'
