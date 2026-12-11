#!/usr/bin/env bash
# The nginx image is the one in the Dockerfile, so the check tests the config that ships.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
nginx_image="$(sed -n 's/^FROM \(nginx:[^ ]*\).*/\1/p' "$root/Dockerfile" | head -n 1)"
httpd_image="httpd:2.4"

if [ -z "$nginx_image" ]; then
  echo "check-configs: no nginx image in the Dockerfile." >&2
  exit 1
fi

# httpd -t does not read .htaccess, so the test vhost includes it. The request test below runs
# the real .htaccess with AllowOverride All.
echo "== httpd -t ($httpd_image)"
work="$(mktemp -d)"
trap 'rm -rf "$work"; docker rm -f deploy-check-httpd deploy-check-nginx >/dev/null 2>&1 || true' EXIT
mkdir -p "$work/spa/assets"
echo "shell" > "$work/spa/_shell.html"
echo "app" > "$work/spa/assets/app.js"
echo "worker" > "$work/spa/sw.js"
cp "$root/deploy/.htaccess" "$work/spa/.htaccess"
chmod -R a+rX "$work"

httpd_args=(
  -v "$work/spa:/var/www/spa:ro"
  -v "$root/deploy/check/httpd-vhost.conf:/usr/local/apache2/conf/extra/spa-vhost.conf:ro"
)
setup='echo "Include conf/extra/spa-vhost.conf" >> /usr/local/apache2/conf/httpd.conf'
docker run --rm "${httpd_args[@]}" "$httpd_image" \
  sh -c "$setup && httpd -t"

echo "== httpd requests ($httpd_image)"
docker run -d --name deploy-check-httpd -p 127.0.0.1:8089:80 "${httpd_args[@]}" "$httpd_image" \
  sh -c "$setup && httpd-foreground" >/dev/null
wait_for() {
  for _ in $(seq 1 30); do
    if curl -s -o /dev/null "http://127.0.0.1:$1/"; then
      return
    fi
    sleep 1
  done
}
wait_for 8089

status() {
  curl -s -o /dev/null -w '%{http_code}' -H 'Host: spa.test' "http://127.0.0.1:8089$1"
}
failed=0

expect_header() {
  local host="$1" port="$2" path="$3" line="$4" headers
  headers="$(curl -s -D - -o /dev/null -H "Host: $host" "http://127.0.0.1:$port$path" | tr -d '\r')"
  if grep -qiF -- "$line" <<<"$headers"; then
    echo "ok   $path has $line"
  else
    echo "FAIL $path has no $line" >&2
    failed=1
  fi
}

expect_security_headers() {
  local host="$1" port="$2" path="$3" csp="$4"
  expect_header "$host" "$port" "$path" "Content-Security-Policy: $csp"
  expect_header "$host" "$port" "$path" "frame-ancestors 'none'"
  expect_header "$host" "$port" "$path" "Strict-Transport-Security: max-age=31536000; includeSubDomains"
  expect_header "$host" "$port" "$path" "X-Content-Type-Options: nosniff"
  expect_header "$host" "$port" "$path" "Referrer-Policy: strict-origin-when-cross-origin"
  expect_header "$host" "$port" "$path" "Permissions-Policy: accelerometer=()"
}

expect() {
  local actual
  actual="$(status "$1")"
  if [ "$actual" = "$2" ]; then
    echo "ok   $1 -> $actual"
  else
    echo "FAIL $1 -> $actual (expected $2)" >&2
    failed=1
  fi
}
expect / 200
expect /some/unknown/route 200
expect /sw.js 200
expect /assets/app.js 200
expect /assets/missing.js 404
for path in / /sw.js /assets/app.js /assets/missing.js; do
  expect_security_headers spa.test 8089 "$path" "frame-ancestors 'none'"
done

echo "== nginx -t ($nginx_image)"
printf 'map $host $csp_script_hashes {\n  default "%s";\n}\n' "'sha256-check'" > "$work/csp.conf"
echo "manifest" > "$work/spa/manifest.webmanifest"
echo '{"sha":"check"}' > "$work/spa/version.json"
nginx_args=(
  -v "$root/deploy/nginx.conf:/etc/nginx/conf.d/default.conf:ro"
  -v "$work/csp.conf:/etc/nginx/conf.d/csp.conf:ro"
  -v "$work/spa:/usr/share/nginx/html:ro"
)
docker run --rm "${nginx_args[@]}" "$nginx_image" nginx -t

echo "== nginx requests ($nginx_image)"
docker run -d --name deploy-check-nginx -p 127.0.0.1:8088:80 "${nginx_args[@]}" "$nginx_image" >/dev/null
wait_for 8088
for path in / /some/unknown/route /sw.js /manifest.webmanifest /version.json /assets/app.js /assets/missing.js; do
  expect_security_headers localhost 8088 "$path" "default-src 'self'; script-src 'self' 'sha256-check';"
done
expect_header localhost 8088 /sw.js "Cache-Control: no-cache"
expect_header localhost 8088 /version.json "Cache-Control: no-store"
expect_header localhost 8088 /assets/app.js "Cache-Control: public, max-age=31536000, immutable"
exit "$failed"
