#!/usr/bin/env bash
# Deploys Least Count: the game server to Render, then the web app to Cloudflare Pages.
#
#   ./scripts/deploy.sh [all|server|web] [--skip-checks] [--smoke] [--force]
#   npm run deploy -- web --skip-checks
#
#   all            server, then web (default). Server first, so browsers never get a client
#                  that speaks a protocol the server doesn't know yet.
#   --skip-checks  skip typecheck, lint and tests
#   --smoke        after deploying, play a full networked match against production
#   --force        deploy from a branch other than main, or with uncommitted changes
#
# Settings come from .env.deploy in the repo root (see .env.deploy.example). Works in Git Bash.

set -euo pipefail

cd "$(dirname "$0")/.."

target="all"
skip_checks=false
smoke=false
force=false
for arg in "$@"; do
  case "$arg" in
    all | server | web) target="$arg" ;;
    --skip-checks) skip_checks=true ;;
    --smoke) smoke=true ;;
    --force) force=true ;;
    -h | --help)
      sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $arg (try --help)" >&2
      exit 1
      ;;
  esac
done

step() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
fail() {
  printf '\n\033[1;31mDeploy stopped: %s\033[0m\n' "$*" >&2
  exit 1
}

# --- Settings ---------------------------------------------------------------------------------

if [[ ! -f .env.deploy ]]; then
  fail ".env.deploy is missing. Copy .env.deploy.example to .env.deploy and fill it in."
fi
set -a
# shellcheck disable=SC1091
source .env.deploy
set +a

missing=()
[[ -z "${SERVER_URL:-}" ]] && missing+=(SERVER_URL)
if [[ "$target" != "web" && -z "${RENDER_DEPLOY_HOOK:-}" ]]; then missing+=(RENDER_DEPLOY_HOOK); fi
if [[ "$target" != "server" && -z "${PAGES_PROJECT:-}" ]]; then missing+=(PAGES_PROJECT); fi
if ((${#missing[@]})); then
  fail "set ${missing[*]} in .env.deploy."
fi
SERVER_URL="${SERVER_URL%/}"

# --- Guard: ship only what's on main ----------------------------------------------------------

if [[ "$force" == false ]]; then
  branch="$(git rev-parse --abbrev-ref HEAD)"
  [[ "$branch" == "main" ]] || fail "you're on '$branch'. Deploy from main (or pass --force)."
  [[ -z "$(git status --porcelain)" ]] || fail "uncommitted changes. Commit or stash them (or pass --force)."
  git fetch -q origin main
  [[ "$(git rev-list --count HEAD..origin/main)" == "0" ]] ||
    fail "main is behind origin/main. Run 'git pull' first."
fi

# --- Checks -----------------------------------------------------------------------------------

if [[ "$skip_checks" == false ]]; then
  step "Checks: typecheck, lint, tests"
  npm run typecheck
  npm run lint
  npm test
fi

# --- Server: Render ---------------------------------------------------------------------------

wait_for_health() {
  local url="$SERVER_URL/health" waited=0 limit=300
  printf 'Waiting for %s ' "$url"
  until curl -fsS --max-time 10 "$url" >/dev/null 2>&1; do
    ((waited >= limit)) && {
      echo
      fail "$url didn't answer within $((limit / 60)) minutes. Check the Render dashboard logs."
    }
    printf '.'
    sleep 5
    waited=$((waited + 5))
  done
  echo " up"
}

deploy_server() {
  step "Server: triggering a Render deploy"
  curl -fsS -X POST "$RENDER_DEPLOY_HOOK" >/dev/null || fail "the Render deploy hook was refused."
  echo "Deploy started. Render builds for a few minutes; the old version serves until then."
  # The old instance answers /health until the new one takes over, so give the build a head
  # start before waiting on it.
  sleep 20
  wait_for_health
}

# --- Web: Cloudflare Pages --------------------------------------------------------------------

deploy_web() {
  step "Web: building with VITE_SERVER_URL=$SERVER_URL"
  VITE_SERVER_URL="$SERVER_URL" npm run build -w @least-count/web

  step "Web: uploading to Cloudflare Pages ($PAGES_PROJECT)"
  npx --yes wrangler@4 pages deploy apps/web/dist \
    --project-name "$PAGES_PROJECT" \
    --branch main \
    --commit-hash "$(git rev-parse HEAD)" \
    --commit-message "$(git log -1 --pretty=%s)" \
    --commit-dirty="$([[ -n "$(git status --porcelain)" ]] && echo true || echo false)"
}

case "$target" in
  server) deploy_server ;;
  web) deploy_web ;;
  all)
    deploy_server
    deploy_web
    ;;
esac

if [[ "$smoke" == true ]]; then
  step "Smoke test: a full networked match against $SERVER_URL"
  npm run smoke -w @least-count/server "$SERVER_URL"
fi

step "Done"
[[ "$target" != "web" ]] && echo "Server: $SERVER_URL (health: $SERVER_URL/health)"
[[ "$target" != "server" ]] && echo "Web:    https://$PAGES_PROJECT.pages.dev"
exit 0
