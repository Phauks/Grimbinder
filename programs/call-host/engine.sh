#!/usr/bin/env bash
# Builds the engine where Tauri bundles it from (../app/binaries), named for the computer it is for.
# engine.sh [rust target]: this computer's by default; `universal-apple-darwin` runs on every Mac.
set -euo pipefail
cd "$(dirname "$0")/engine"
target=${1:-$(rustc -vV | sed -n 's/^host: //p')}
out=../../app/binaries/call-engine
mkdir -p ../../app/binaries

build() { # rust target, GOOS, GOARCH, ending
	CGO_ENABLED=0 GOOS=$2 GOARCH=$3 go build -trimpath -ldflags "-s -w ${5:-}" -o "$out-$1${4:-}" .
}

case $target in
x86_64-unknown-linux-gnu) build "$target" linux amd64 ;;
aarch64-unknown-linux-gnu) build "$target" linux arm64 ;;
# A program for the window's use, so Windows opens no console for it.
x86_64-pc-windows-msvc) build "$target" windows amd64 .exe "-H=windowsgui" ;;
*-apple-darwin)
	build aarch64-apple-darwin darwin arm64
	build x86_64-apple-darwin darwin amd64
	if [ "$target" = universal-apple-darwin ]; then
		lipo -create -output "$out-$target" "$out-aarch64-apple-darwin" "$out-x86_64-apple-darwin"
	fi
	;;
*)
	echo "No engine for $target" >&2
	exit 1
	;;
esac
