# Instala a skill portfolio-creator no Hermes e no Claude Code (Windows / PowerShell).
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'portfolio-creator'
if (-not (Test-Path (Join-Path $src 'SKILL.md'))) { throw "SKILL.md nao encontrado em $src" }
$hermesHome = if ($env:HERMES_HOME) { $env:HERMES_HOME } else { Join-Path $HOME '.hermes' }
$claudeHome = if ($env:CLAUDE_HOME) { $env:CLAUDE_HOME } else { Join-Path $HOME '.claude' }
function Install-To($home_, $rel, $name) {
  if (-not (Test-Path $home_)) { Write-Host "$name nao encontrado (pulando)"; return }
  $dest = Join-Path $home_ $rel
  if (Test-Path $dest) { Move-Item $dest "$dest.bak-$(Get-Date -Format yyyyMMdd-HHmmss)" }
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  Copy-Item $src $dest -Recurse
  Write-Host "OK ${name}: $dest"
}
Install-To $hermesHome 'skills\productivity\portfolio-creator' 'Hermes'
Install-To $claudeHome 'skills\portfolio-creator' 'Claude Code'
