#!/usr/bin/env bash
# Envio automático ao GitHub. Roda a cada 5 min pelo launchd (macOS).
# Segurança: aborta se achar qualquer valor do .env ou padrão de chave nas mudanças.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
export GIT_TERMINAL_PROMPT=0
LOG="$HOME/Library/Logs/bm-auto-sync.log"
say() { echo "$(date '+%F %T') $*" >> "$LOG"; }
LOCK="/tmp/bm-auto-sync.lock"
mkdir "$LOCK" 2>/dev/null || { exit 0; }; trap 'rmdir "$LOCK"' EXIT
BRANCH=main
git fetch -q origin 2>>"$LOG" || { say "fetch falhou (sem rede/login?)"; exit 0; }
if [ -z "$(git status --porcelain)" ] && [ "$(git rev-list --count origin/$BRANCH..HEAD)" = 0 ] && [ "$(git rev-list --count HEAD..origin/$BRANCH)" = 0 ]; then exit 0; fi
if ! git pull --rebase --autostash -q origin "$BRANCH" 2>>"$LOG"; then
  git rebase --abort 2>/dev/null; say "CONFLITO no pull: nada enviado, resolva manualmente"; exit 1
fi
git add -A
if ! git diff --cached --quiet; then
  bad=""
  if [ -f .env ]; then
    while IFS= read -r v; do [ ${#v} -ge 10 ] && git diff --cached | grep -qF -- "$v" && bad="valor do .env"; done < <(grep -vE '^\s*#' .env | grep '=' | cut -d= -f2- | tr -d '"'"'")
  fi
  git diff --cached | grep -E -q 'sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|xai-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY' && bad="padrão de chave"
  git diff --cached --name-only | grep -E -q '(^|/)\.env$|^data/' && bad="arquivo .env/data"
  if [ -n "$bad" ]; then git reset -q; say "BLOQUEADO ($bad): nada enviado, revise as mudanças"; exit 1; fi
  git -c user.name="BM Auto Sync" -c user.email="noreply@users.noreply.github.com" commit -q -m "auto-sync: $(date '+%F %T') ($(git diff --cached --name-only | wc -l | tr -d ' ') arquivos)"
fi
if git push -q origin "HEAD:$BRANCH" 2>>"$LOG"; then say "enviado: $(git log --oneline -1)"; else say "push falhou"; exit 1; fi
