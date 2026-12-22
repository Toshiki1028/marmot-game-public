# Run without -Apply to preview. No Git commands are executed.
[CmdletBinding(SupportsShouldProcess = $true)]
param([switch]$Apply)

$ErrorActionPreference = 'Stop'
$sourceRoot = [IO.Path]::GetFullPath((Split-Path $PSScriptRoot -Parent)).TrimEnd('\')
$targetRoot = [IO.Path]::GetFullPath((Join-Path (Split-Path $sourceRoot -Parent) 'marmot-game-public')).TrimEnd('\')
if ((Split-Path $sourceRoot -Leaf) -ne 'marmot-game' -or $targetRoot -eq $sourceRoot) {
    throw 'Unexpected source or destination. Keep this script in marmot-game/scripts.'
}

# Exact root/doc/script files, plus game asset formats only. Never copy .git.
$files = @('index.html', 'style.css', 'game.js', 'debug.css', 'debug.js',
    'README.md', '.gitignore', '.nojekyll', 'docs/game-spec.md',
    'docs/screen-design.md', 'docs/persona.md', 'docs/market-research.md',
    'docs/sitemap.md', 'docs/public-release.md', 'docs/Bangers-OFL.txt', 'scripts/Sync-Public.ps1')
$assetExtensions = @('.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico',
    '.mp3', '.wav', '.ogg', '.m4a', '.woff', '.woff2', '.ttf', '.otf')

function Assert-NoLink([string]$Path) {
    if ((Test-Path -LiteralPath $Path) -and
        ((Get-Item -LiteralPath $Path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Links/junctions are not allowed: $Path"
    }
}
Assert-NoLink $sourceRoot
Assert-NoLink $targetRoot
# Do not follow a junction in either assets tree or a managed file's parents.
foreach ($root in @($sourceRoot, $targetRoot)) {
    foreach ($relative in @('assets', 'docs', 'scripts')) {
        $directory = Join-Path $root $relative
        Assert-NoLink $directory
        if (Test-Path -LiteralPath $directory) {
            $queue = New-Object 'System.Collections.Generic.Queue[string]'
            $queue.Enqueue($directory)
            while ($queue.Count) {
                foreach ($entry in Get-ChildItem -LiteralPath $queue.Dequeue() -Force) {
                    Assert-NoLink $entry.FullName
                    if ($entry.PSIsContainer) { $queue.Enqueue($entry.FullName) }
                }
            }
        }
    }
}
foreach ($relative in $files) {
    $path = Join-Path $sourceRoot $relative
    Assert-NoLink $path
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Required file missing: $relative" }
    Assert-NoLink (Join-Path $targetRoot $relative)
}
$sourceAssets = @(Get-ChildItem -LiteralPath (Join-Path $sourceRoot 'assets') -Recurse -File -Force)
$assetFolders = @('backgrounds', 'carrots', 'characters', 'effects', 'logo', 'mark',
    'results', 'stop', 'title', 'ui', 'audio', 'sounds', 'fonts')
$badAssets = @($sourceAssets | Where-Object {
    $relativeAsset = $_.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/')
    $parts = $relativeAsset.Split('/')
    $_.Extension.ToLowerInvariant() -notin $assetExtensions -or
        $parts.Length -lt 3 -or $parts[1] -notin $assetFolders -or
        ($parts | Where-Object { $_.StartsWith('.') -or $_ -match '^(cache|temp|tmp|backup|backups|browser-profile)$' })
})
if ($badAssets.Count) { throw 'Unapproved asset files found. Review the assets folder before publishing.' }
$files += @($sourceAssets | ForEach-Object { $_.FullName.Substring($sourceRoot.Length + 1).Replace('\', '/') })
$plan = @()
foreach ($relative in $files) {
    $from = Join-Path $sourceRoot $relative
    $to = Join-Path $targetRoot $relative
    if (Test-Path -LiteralPath $to -PathType Container) { throw "File/directory conflict: $relative" }
    if (-not (Test-Path -LiteralPath $to)) {
        $plan += [pscustomobject]@{ Action = 'ADD'; Path = $relative }
    } elseif ((Get-FileHash -LiteralPath $from -Algorithm SHA256).Hash -ne
              (Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash) {
        $plan += [pscustomobject]@{ Action = 'UPDATE'; Path = $relative }
    }
}
# Deletions are restricted to approved game asset formats under assets/.
# Exact managed files above are required; missing source files abort the sync.
if (Test-Path -LiteralPath (Join-Path $targetRoot 'assets')) {
    foreach ($item in Get-ChildItem -LiteralPath (Join-Path $targetRoot 'assets') -Recurse -File -Force) {
        $relative = $item.FullName.Substring($targetRoot.Length + 1).Replace('\', '/')
        if ($item.Extension.ToLowerInvariant() -in $assetExtensions -and $relative -notin $files) {
            $plan += [pscustomobject]@{ Action = 'DELETE'; Path = $relative }
        }
    }
}
if (-not $plan.Count) { Write-Output 'Already up to date.'; return }
$plan | Format-Table -AutoSize | Out-Host
Write-Output ("{0} change(s). Destination: {1}" -f $plan.Count, $targetRoot)
if (-not $Apply) { Write-Output 'Preview only. Run with -Apply to synchronize.'; return }
foreach ($change in $plan) {
    $targetPath = [IO.Path]::GetFullPath((Join-Path $targetRoot $change.Path))
    if (-not $targetPath.StartsWith($targetRoot + '\', [StringComparison]::OrdinalIgnoreCase) -or
        $change.Path -match '(^|[/\\])\.git([/\\]|$)') { throw 'Unsafe destination.' }
    if ($PSCmdlet.ShouldProcess($targetPath, $change.Action)) {
        if ($change.Action -eq 'DELETE') {
            Remove-Item -LiteralPath $targetPath -Force
        } else {
            $parent = Split-Path $targetPath -Parent
            if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
            Copy-Item -LiteralPath (Join-Path $sourceRoot $change.Path) -Destination $targetPath -Force
            if ((Get-FileHash -LiteralPath $targetPath).Hash -ne
                (Get-FileHash -LiteralPath (Join-Path $sourceRoot $change.Path)).Hash) {
                throw "Copy verification failed: $($change.Path)"
            }
        }
    }
}
Write-Output 'Synchronization finished. No commit or push was performed.'
