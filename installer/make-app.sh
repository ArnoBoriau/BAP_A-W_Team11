#!/bin/bash
# Packs the Agora app into one zip to send to the client: installer/out/Agora.zip
#
#   installer/make-app.sh             the game as it is in the last commit
#   installer/make-app.sh --no-keys   without the Supabase keys (agora/.env.local)
#   installer/make-app.sh --uncommitted   with agora/ as it is now, also what isn't
#                                     committed (to test; send only committed ones)
#
# One zip for a Mac and for Windows. It holds a folder "Agora" with:
#   Agora.app             the Mac app. In it: the game (agora/, from git: only
#                         what's committed), the starter and its page, the
#                         Supabase keys, and windows/launch.ps1
#   Agora (Windows).cmd   Windows' way in: on Windows, Agora.app is just a
#                         folder, and this starts what's inside it
#   Read me first (Mac).txt, Read me first (Windows).txt
# No modules and no Node.js: those are downloaded on the first start, for the
# computer it runs on (Mac or Windows, Apple silicon, Intel or ARM).

set -euo pipefail
cd "$(dirname "$0")"
INSTALLER="$(pwd)"
ROOT="$(git rev-parse --show-toplevel)"
OUT="$INSTALLER/out"
KEYS=1
UNCOMMITTED=0
for arg in "$@"; do
  case "$arg" in
    --no-keys) KEYS=0 ;;
    --uncommitted) UNCOMMITTED=1 ;;
    *) echo "Unknown option: $arg" >&2; exit 1 ;;
  esac
done

# A copy with Windows line endings.
crlf() { perl -pe 's/\r?\n/\r\n/' "$@"; }
say() { printf '\033[1m%s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*"; }

# Only what's committed goes in: say so if agora/ has changes that aren't.
VERSION="$(git -C "$ROOT" log -1 --format=%cd --date=format:%Y.%m.%d)-$(git -C "$ROOT" rev-parse --short HEAD)"
if [ -n "$(git -C "$ROOT" status --porcelain -- agora)" ]; then
  if [ "$UNCOMMITTED" = 1 ]; then
    VERSION="$VERSION-$(date +%H%M%S)" # a new version every time: the app unpacks it again
    warn "Packing agora/ with its uncommitted changes, to test. Commit before sending."
  else
    warn "agora/ has changes that aren't committed. They are NOT in the app: commit them first to include them."
  fi
fi
say "Agora $VERSION"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
APP="$STAGE/Agora/Agora.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/starter"

# The app itself.
sed "s/__VERSION__/$VERSION/g" app/Info.plist >"$APP/Contents/Info.plist"
cp app/Agora "$APP/Contents/MacOS/Agora"
chmod +x "$APP/Contents/MacOS/Agora"
cp starter/starter.mjs starter/page.html "$APP/Contents/Resources/starter/"
# Windows: its launcher inside, and the file to double-click next to the app.
# Windows line endings, so cmd.exe reads them right.
mkdir -p "$APP/Contents/Resources/windows"
crlf windows/launch.ps1 >"$APP/Contents/Resources/windows/launch.ps1"
crlf "windows/Agora (Windows).cmd" >"$STAGE/Agora/Agora (Windows).cmd"

# The game, from the last commit.
mkdir -p "$STAGE/game"
if [ "$UNCOMMITTED" = 1 ]; then
  (cd "$ROOT" && git ls-files -z --cached --others --exclude-standard -- agora | xargs -0 tar -c 2>/dev/null) | tar -x -C "$STAGE/game"
else
  git -C "$ROOT" archive HEAD agora | tar -x -C "$STAGE/game"
fi
if [ "$KEYS" = 1 ] && [ -f "$ROOT/agora/.env.local" ]; then
  grep -E '^SUPABASE_(URL|SECRET_KEY)=' "$ROOT/agora/.env.local" >"$STAGE/game/agora/.env.local"
  warn "The Supabase secret key is in this app (it saves the houses). Only send it to the client, never share it publicly."
elif [ "$KEYS" = 1 ]; then
  warn "No agora/.env.local: the app runs without the database (built-in materials, houses not saved)."
fi
COPYFILE_DISABLE=1 tar -czf "$APP/Contents/Resources/agora.tar.gz" -C "$STAGE/game/agora" .
LOCK="$(shasum -a 256 "$STAGE/game/agora/package-lock.json" | cut -c1-16)"
printf '{ "version": "%s", "lock": "%s" }\n' "$VERSION" "$LOCK" >"$APP/Contents/Resources/payload.json"

# The icon: the game's favicon, as a macOS icon (skipped if that doesn't work).
ICONSET="$STAGE/AppIcon.iconset"
mkdir -p "$ICONSET"
if qlmanage -t -s 1024 -o "$STAGE" "$INSTALLER/app/icon.svg" >/dev/null 2>&1 && [ -f "$STAGE/icon.svg.png" ]; then
  for size in 16 32 128 256 512; do
    sips -z $size $size "$STAGE/icon.svg.png" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
    sips -z $((size * 2)) $((size * 2)) "$STAGE/icon.svg.png" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns" || warn "No icon (iconutil failed)."
else
  warn "No icon (couldn't draw installer/app/icon.svg)."
fi

# A signature of its own (ad hoc: no Apple developer account). Without one,
# an Apple silicon Mac refuses to run it at all.
codesign --force --deep --sign - "$APP" >/dev/null

cp "client/Read me first (Mac).txt" "$STAGE/Agora/"
crlf "client/Read me first (Windows).txt" >"$STAGE/Agora/Read me first (Windows).txt" # Notepad on older Windows wants \r\n

mkdir -p "$OUT"
rm -f "$OUT/Agora.zip"
ditto -c -k --sequesterRsrc --keepParent "$STAGE/Agora" "$OUT/Agora.zip"
say "Done: installer/out/Agora.zip ($(du -h "$OUT/Agora.zip" | cut -f1))"
