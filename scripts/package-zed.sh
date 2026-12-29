#!/usr/bin/env bash
set -euo pipefail

version="${1:-0.0.0}"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "Expected a numeric release version, got $version" >&2
    exit 1
fi

archive="window-theme-zed-$version.zip"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT

mkdir -p "$stage/window-theme/themes"
sed "s/^version = .*/version = \"$version\"/" zed/extension.toml > "$stage/window-theme/extension.toml"
cp zed/themes/window.json "$stage/window-theme/themes/"
cp LICENSE "$stage/window-theme/"
(cd "$stage" && zip -qr "$archive" window-theme)
mv "$stage/$archive" .
echo "$archive"
