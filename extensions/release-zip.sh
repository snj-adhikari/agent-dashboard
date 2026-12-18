#!/usr/bin/env bash
# Usage: release-zip.sh <extension-dir> [tag] [out-dir]. Zips the tracked files, minus tests and dev files, as <name>-v<version>.zip.
set -euo pipefail

src="${1:?usage: release-zip.sh <extension-dir> [tag] [out-dir]}"
src="${src%/}"
tag="${2:-}"
out="${3:-dist}"
name="$(basename "$src")"
version="$(jq -er .version "$src/manifest.json")"

if [ -n "$tag" ] && [ "$tag" != "$name-v$version" ]; then
  echo "::error::Tag $tag does not match $src/manifest.json version $version (want $name-v$version)" >&2
  exit 1
fi

mkdir -p "$out"
zip="$(cd "$out" && pwd)/$name-v$version.zip"
rm -f "$zip"
files="$(git -C "$src" ls-files | grep -vE '(^|/)\.|\.test\.js$|(^|/)package(-lock)?\.json$|(^|/)node_modules/' || true)"
[ -n "$files" ] || { echo "::error::No files to zip in $src" >&2; exit 1; }
(cd "$src" && printf '%s\n' "$files" | zip -qX "$zip" -@)
echo "$zip"
