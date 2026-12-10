#!/usr/bin/env bash
#
# Deploy The Splash Page (static Astro site) to splash.roshanind.dev on the DigitalOcean droplet.
#
# Safe to re-run. The first run sets the server up; later runs just ship the new build.
#   1. Builds the site locally (npm run build -> dist/)
#   2. nginx vhost for $DOMAIN (rewritten every run, rolled back if `nginx -t` fails)
#   3. Let's Encrypt certificate (webroot; auto-renews and reloads nginx)
#   4. Syncs dist/ to the droplet and smoke-tests the site
#
# Usage:
#   ./deploy.sh              # build, set up anything missing, ship
#   ./deploy.sh --site-only  # build and ship only (skip the nginx/certificate checks)
#   ./deploy.sh --no-build   # ship the existing dist/ as it is
#
# Needs SSH_HOST (droplet IP) and ADMIN_EMAIL (Let's Encrypt notices) in ./.env or the environment.
# Before the first run, add a Cloudflare A record: splash -> droplet IP, DNS only (grey cloud).
# Other overrides: SSH_USER, SSH_PORT, SSH_KEY, DOMAIN, REMOTE_DIR.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$ROOT_DIR/.env"
env_get() { [[ -f "$ENV_FILE" ]] && sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }

SSH_HOST="${SSH_HOST:-$(env_get SSH_HOST)}"
SSH_USER="${SSH_USER:-root}"
SSH_PORT="${SSH_PORT:-22}"
SSH_KEY="${SSH_KEY:-}"
ADMIN_EMAIL="${ADMIN_EMAIL:-$(env_get ADMIN_EMAIL)}"
DOMAIN="${DOMAIN:-splash.roshanind.dev}"
REMOTE_DIR="${REMOTE_DIR:-/var/www/the-splash-page}"
WEB_USER="${WEB_USER:-www-data}"

log()  { printf '\n\033[1;32m==> %s\033[0m\n' "$1"; }
warn() { printf '\033[1;33m!!  %s\033[0m\n' "$1"; }
die()  { printf '\033[1;31mxx  %s\033[0m\n' "$1" >&2; exit 1; }
usage() { sed -n '2,18p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0; }

SETUP=1
BUILD=1
for arg in "$@"; do
  case "$arg" in
    --site-only) SETUP=0 ;;
    --no-build)  BUILD=0 ;;
    -h|--help)   usage ;;
    *) die "Unknown option: $arg (see --help)" ;;
  esac
done

[[ -n "$SSH_HOST" ]] || die "SSH_HOST is not set: add the droplet IP to .env (see .env.example)"
[[ -n "$ADMIN_EMAIL" ]] || die "ADMIN_EMAIL is not set: add it to .env (see .env.example)"

SSH_OPTS=(-p "$SSH_PORT" -o ServerAliveInterval=30)
RSYNC_SSH="ssh -p $SSH_PORT"
if [[ -n "$SSH_KEY" ]]; then SSH_OPTS+=(-i "$SSH_KEY"); RSYNC_SSH+=" -i $SSH_KEY"; fi
REMOTE="$SSH_USER@$SSH_HOST"
remote_exec() { ssh "${SSH_OPTS[@]}" "$REMOTE" "$@"; }

# Runs the script on stdin on the droplet with NAME=value pairs as its environment.
remote_script() {
  local env_args="" kv
  for kv in "$@"; do env_args+="$(printf '%q' "$kv") "; done
  { printf '%s\n' 'set -euo pipefail; say() { printf "    %s\n" "$*"; }; fail() { printf "xx  %s\n" "$*" >&2; exit 1; }'; cat; } \
    | remote_exec "env $env_args bash -s"
}

# Cache the key passphrase for this run (a deploy makes several ssh calls).
ensure_ssh_agent() {
  if ! ssh-add -l >/dev/null 2>&1; then
    eval "$(ssh-agent -s)" >/dev/null
    trap 'ssh-agent -k >/dev/null 2>&1 || true' EXIT
  fi
  if [[ "$(uname)" == "Darwin" ]]; then
    if [[ -n "$SSH_KEY" ]]; then ssh-add --apple-use-keychain "$SSH_KEY" 2>/dev/null || ssh-add "$SSH_KEY" || true
    else ssh-add --apple-use-keychain 2>/dev/null || ssh-add || true; fi
  else
    if [[ -n "$SSH_KEY" ]]; then ssh-add "$SSH_KEY" || true; else ssh-add || true; fi
  fi
}

# ----------------------------------------------------------------------------
# 1. Build
# ----------------------------------------------------------------------------
if [[ "$BUILD" == 1 ]]; then
  log "Building the site"
  (cd "$ROOT_DIR" && npm run build)
fi
[[ -f "$ROOT_DIR/dist/index.html" ]] || die "No dist/index.html: run without --no-build."

ensure_ssh_agent
log "Connecting to $REMOTE"
remote_exec true || die "SSH to $REMOTE failed."

# ----------------------------------------------------------------------------
# 2-3. nginx vhost + certificate
# ----------------------------------------------------------------------------
if [[ "$SETUP" == 1 ]]; then
  log "Checking server setup for $DOMAIN"
  remote_script DOMAIN="$DOMAIN" SITE_DIR="$REMOTE_DIR" WEB_USER="$WEB_USER" \
    LE_EMAIL="$ADMIN_EMAIL" PUBLIC_IP="$SSH_HOST" <<'EOF'
command -v nginx >/dev/null || fail "nginx isn't installed on this droplet."
mkdir -p "$SITE_DIR"
chown "$WEB_USER:$WEB_USER" "$SITE_DIR"

LE_CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
LE_KEY="/etc/letsencrypt/live/$DOMAIN/privkey.pem"
SELF_CERT="/etc/ssl/certs/$DOMAIN-selfsigned.pem"
SELF_KEY="/etc/ssl/private/$DOMAIN-selfsigned.key"
VHOST="/etc/nginx/sites-available/$DOMAIN"

write_vhost() {
  local cert="$1" key="$2" ssl_opts="" tmp had_old=0
  [ -f /etc/letsencrypt/options-ssl-nginx.conf ] && ssl_opts="include /etc/letsencrypt/options-ssl-nginx.conf;"
  tmp="$(mktemp)"
  cat > "$tmp" <<'NGINX'
# Managed by the-splash-page/deploy.sh: changes here are overwritten on the next deploy.
server {
    listen 80;
    server_name __DOMAIN__;

    location ^~ /.well-known/acme-challenge/ {
        root __SITE_DIR__;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl;
    server_name __DOMAIN__;

    ssl_certificate __CERT__;
    ssl_certificate_key __KEY__;
    __SSL_OPTS__

    root __SITE_DIR__;
    index index.html;
    error_page 404 /404.html;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header Strict-Transport-Security "max-age=31536000" always;

    location ~ /\.(?!well-known) { deny all; }

    # Astro's hashed bundles never change under the same name.
    location ^~ /_astro/ {
        expires 1y;
        add_header Cache-Control "public, immutable" always;
        access_log off;
        try_files $uri =404;
    }
    location ~* \.(?:png|jpe?g|gif|ico|webp|avif|svg|woff2?)$ {
        expires 7d;
        access_log off;
        try_files $uri =404;
    }
    location / {
        add_header Cache-Control "no-cache" always;
        try_files $uri $uri/ $uri.html =404;
    }
}
NGINX
  sed -i -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__SITE_DIR__|$SITE_DIR|g" -e "s|__CERT__|$cert|" \
         -e "s|__KEY__|$key|" -e "s|__SSL_OPTS__|$ssl_opts|" "$tmp"

  if [ -f "$VHOST" ] && cmp -s "$tmp" "$VHOST"; then rm -f "$tmp"; return 0; fi
  [ -f "$VHOST" ] && { cp "$VHOST" "$VHOST.bak"; had_old=1; }
  mv "$tmp" "$VHOST"
  chmod 644 "$VHOST"
  ln -sf "$VHOST" "/etc/nginx/sites-enabled/$DOMAIN"
  if nginx -t 2>/tmp/splash-nginx-test.log; then
    systemctl reload nginx
    say "nginx vhost updated ($(basename "$cert"))"
  else
    cat /tmp/splash-nginx-test.log >&2
    if [ "$had_old" = 1 ]; then mv "$VHOST.bak" "$VHOST"; else rm -f "$VHOST" "/etc/nginx/sites-enabled/$DOMAIN"; fi
    fail "nginx config test failed: previous config restored, nothing reloaded."
  fi
}

if [ -f "$LE_CERT" ]; then
  write_vhost "$LE_CERT" "$LE_KEY"
else
  # Until Let's Encrypt works, a short-lived self-signed cert keeps the 443 block valid.
  if [ ! -f "$SELF_CERT" ]; then
    openssl req -x509 -nodes -newkey rsa:2048 -days 30 -subj "/CN=$DOMAIN" \
      -keyout "$SELF_KEY" -out "$SELF_CERT" </dev/null >/dev/null 2>&1
    chmod 600 "$SELF_KEY"
  fi
  write_vhost "$SELF_CERT" "$SELF_KEY"

  if ! getent hosts "$DOMAIN" >/dev/null; then
    say "DNS for $DOMAIN doesn't resolve yet: skipping the certificate for now."
    say "Add an A record:  splash  ->  $PUBLIC_IP (DNS only), then re-run ./deploy.sh"
  else
    command -v certbot >/dev/null || { say "Installing certbot"; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq certbot </dev/null >/dev/null; }
    say "Requesting Let's Encrypt certificate for $DOMAIN"
    if certbot certonly --webroot -w "$SITE_DIR" -d "$DOMAIN" --non-interactive --agree-tos \
         -m "$LE_EMAIL" --keep-until-expiring --deploy-hook "systemctl reload nginx" </dev/null >/tmp/splash-certbot.log 2>&1; then
      write_vhost "$LE_CERT" "$LE_KEY"
      rm -f "$SELF_CERT" "$SELF_KEY"
    else
      tail -n 15 /tmp/splash-certbot.log >&2
      say "Certificate request failed: the site still runs on a temporary self-signed cert."
      say "If the Cloudflare record is proxied (orange cloud), switch it to DNS only, re-run, then switch it back."
    fi
  fi
fi
EOF
fi

# ----------------------------------------------------------------------------
# 4. Ship
# ----------------------------------------------------------------------------
log "Syncing dist/ to $REMOTE_DIR"
remote_exec "test -d '$REMOTE_DIR'" || die "$REMOTE_DIR doesn't exist yet: run ./deploy.sh without --site-only first."
# .well-known holds certbot's challenge files, so --delete must leave it alone.
rsync -az --delete --exclude '.well-known/' --exclude '.DS_Store' \
  --chmod=u=rwX,go=rX \
  -e "$RSYNC_SSH" "$ROOT_DIR/dist/" "$REMOTE:$REMOTE_DIR/"

log "Smoke test"
origin_code="$(curl -sk -o /dev/null -w '%{http_code}' --max-time 20 --resolve "$DOMAIN:443:$SSH_HOST" "https://$DOMAIN/" || true)"
echo "    origin  https://$DOMAIN/ via $SSH_HOST -> HTTP $origin_code"
public_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "https://$DOMAIN/" || true)"
echo "    public  https://$DOMAIN/ -> HTTP $public_code"
[[ "$origin_code" == "200" ]] || warn "The origin didn't return 200: check  ssh $REMOTE 'tail -n 50 /var/log/nginx/error.log'"
[[ "$public_code" == "200" ]] || warn "The public URL isn't serving yet (DNS, certificate or Cloudflare SSL mode)."

log "Deploy complete -> https://$DOMAIN"
