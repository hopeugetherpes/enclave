#!/usr/bin/env bash
# Validate the actual distributed disk image, including all embedded native helpers.
set -euo pipefail
image=${1:?Provide DMG path}
arch=${2:?Provide arm64 or x86_64}
[[ "$arch" == arm64 || "$arch" == x86_64 ]]
hdiutil verify "$image" -quiet
mount=$(mktemp -d)
cleanup() { hdiutil detach "$mount" -quiet || true; rmdir "$mount" 2>/dev/null || true; }
trap cleanup EXIT
hdiutil attach "$image" -readonly -nobrowse -mountpoint "$mount" -quiet
app="$mount/Enclave.app"
[[ -f "$app/Contents/MacOS/Enclave" ]]
codesign --verify --deep --strict "$app"
count=0
while IFS= read -r -d '' binary; do
  if [[ $(file -b "$binary") == *Mach-O* ]]; then
    slices=$(lipo -archs "$binary")
    echo "${binary#"$app/"}: $slices"
    [[ " $slices " == *" $arch "* ]] || { echo "Missing $arch slice in $binary" >&2; exit 1; }
    count=$((count + 1))
  fi
done < <(find "$app" -type f -print0)
[[ $count -gt 0 ]]
echo "Verified $count Mach-O binaries for $arch in $image"
