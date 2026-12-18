#!/usr/bin/env bash
# Sincroniza o código com o GitHub: traz mudanças, registra as locais e envia.
# Uso: scripts/sync.sh [pull|push|status]   (padrão: status; push exige confirmação)
set -euo pipefail
cd "$(dirname "$0")/.."
BRANCH="${BM_BRANCH:-main}"
case "${1:-status}" in
  status) git fetch -q origin; git status -sb; git log --oneline -5 origin/$BRANCH 2>/dev/null || true ;;
  pull)   git fetch -q origin; git pull --rebase --autostash origin "$BRANCH" ;;
  push)   [ "${2:-}" = "--yes" ] || { echo "Envio ao GitHub exige: scripts/sync.sh push --yes" >&2; exit 3; }
          git fetch -q origin; git pull --rebase --autostash origin "$BRANCH"
          git add -A; git diff --cached --quiet || git commit -m "sync: $(date '+%F %T')"
          git push origin "HEAD:$BRANCH" ;;
  *) echo "uso: $0 [pull|push --yes|status]" >&2; exit 2 ;;
esac
