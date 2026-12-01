#!/usr/bin/env bash
# Builds a self-contained game-portal version (CrazyGames, Newgrounds, etc.) into portal/
# and zips it: no real-money purchases, no outside links or analytics, CrazyGames SDK for ads.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ "${SKIP_BUILD:-}" = 1 ] || npm run build
PORT=8092
pkill -f "vite preview --port $PORT" 2>/dev/null || true
npx --no-install vite preview --port $PORT --host 127.0.0.1 --strictPort >/tmp/pj-portal.log 2>&1 &
SSR=$!
trap 'kill $SSR 2>/dev/null || true' EXIT
for i in $(seq 1 40); do curl -sf "http://127.0.0.1:$PORT/" -o /dev/null && break; sleep 0.5; done
rm -rf portal && mkdir -p portal
cp -R .vercel/output/static/. portal/
curl -sf "http://127.0.0.1:$PORT/" -o portal/index.html
python3 - portal/index.html <<'PY'
import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
s = re.sub(r'<script[^>]*grok\.com[^>]*>\s*</script>', '', s)
s = re.sub(r'<script[^>]*/_vercel/insights[^>]*>\s*</script>', '', s)
s = re.sub(r'<link[^>]*rel="manifest"[^>]*>', '', s)
head = ('<script>(function(){var b=document.createElement("base");b.href=location.href.replace(/[?#].*$/,"").replace(/[^/]*$/,"");document.head.insertBefore(b,document.head.firstChild);if(location.pathname!=="/")history.replaceState(null,"","/"+location.search);window.__PJ_PORTAL=true;})();</script>'
        '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>'
        '<script>document.addEventListener("DOMContentLoaded",function(){window.CrazyGames&&window.CrazyGames.SDK&&window.CrazyGames.SDK.init().catch(function(){});});</script>')
head += '<style>html,body{background:#0b1a2e url(./isle-bg.webp) center/cover no-repeat fixed !important}</style>'
s = s.replace('<head>', '<head>' + head, 1)
# Asset paths must work from any folder the portal serves the game from.
s = s.replace('src="/', 'src="./').replace('href="/', 'href="./').replace('"/assets/', '"./assets/')
open(p, "w", encoding="utf-8").write(s)
PY
rm -rf portal/__grok portal/screenshots
# Absolute asset paths inside the bundles -> relative, so the game runs from a portal subfolder.
python3 - <<'PY2'
import glob, re
dirs = "icons|art|characters|music|voice|assets|sfx|fonts|img|images|tiles"
for f in glob.glob("portal/assets/*.js"):
    s = open(f, encoding="utf-8").read()
    s2 = re.sub(r'([`"\'])/(' + dirs + r')/', r'\1./\2/', s)
    if s2 != s: open(f, "w", encoding="utf-8").write(s2)
for f in glob.glob("portal/assets/*.css"):
    s = open(f, encoding="utf-8").read()
    s2 = re.sub(r'url\((["\']?)/(' + dirs + r')/', r'url(\1../\2/', s)
    if s2 != s: open(f, "w", encoding="utf-8").write(s2)
PY2
(cd portal && rm -f ../block-journey-portal.zip && zip -qr ../block-journey-portal.zip .)
echo "portal ready: $(du -sh portal | cut -f1), files: $(find portal -type f | wc -l), zip: $(du -h block-journey-portal.zip | cut -f1)"
