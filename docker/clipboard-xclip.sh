#!/bin/sh
# Minimal xclip/xsel replacement backed by the shared /clipboard folder.
# The host bridge (clipboard-bridge.ps1) syncs these files with Windows.

mode=write
selection=clipboard

while [ "$#" -gt 0 ]; do
  case "$1" in
    -o|--output) mode=read ;;
    -i|--input) mode=write ;;
    --clipboard|-b) selection=clipboard ;;
    --primary|-p) selection=primary ;;
    -selection)
      shift
      [ "$#" -gt 0 ] && selection="$1"
      ;;
    -t|--target)
      shift
      case "${1:-}" in
        image/*) exit 1 ;;
      esac
      ;;
  esac
  shift
done

[ "$selection" = "clipboard" ] || exit 1

if [ "$mode" = "read" ]; then
  [ -f /clipboard/to-container.txt ] && cat /clipboard/to-container.txt
else
  tmp="/clipboard/from-container.txt.$$"
  cat > "$tmp" && mv "$tmp" /clipboard/from-container.txt
fi
