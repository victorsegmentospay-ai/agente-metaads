#!/usr/bin/env bash
# Instala a skill portfolio-creator no Hermes e no Claude Code (macOS e Linux).
set -euo pipefail
SRC="$(cd "$(dirname "$0")" && pwd)/portfolio-creator"
[ -f "$SRC/SKILL.md" ] || { echo "SKILL.md nao encontrado em $SRC" >&2; exit 1; }
HERMES="${HERMES_HOME:-$HOME/.hermes}/skills/productivity/portfolio-creator"
CLAUDE="${CLAUDE_HOME:-$HOME/.claude}/skills/portfolio-creator"
install_to() {  # $1 = destino, $2 = nome
  local dest="$1"
  if [ -e "$dest" ]; then mv "$dest" "$dest.bak-$(date +%Y%m%d-%H%M%S)"; echo "backup do anterior em $dest.bak-*"; fi
  mkdir -p "$(dirname "$dest")" && cp -R "$SRC" "$dest" && echo "OK $2: $dest"
}
[ -d "${HERMES_HOME:-$HOME/.hermes}" ] && install_to "$HERMES" Hermes || echo "Hermes nao encontrado (pulando)"
[ -d "${CLAUDE_HOME:-$HOME/.claude}" ]  && install_to "$CLAUDE" "Claude Code" || echo "Claude Code nao encontrado (pulando)"
