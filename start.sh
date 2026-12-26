#!/bin/sh
# macOS·Linux: 기본 브라우저로 게임을 연다. 설치나 인터넷이 필요 없다.
cd "$(dirname "$0")" || exit 1
f="$PWD/dist/index.html"
[ -f "$f" ] || { echo "dist/index.html 파일이 없습니다. README.md의 '직접 빌드'를 따라 주세요."; exit 1; }
if command -v open >/dev/null 2>&1; then open "$f"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$f"; else echo "브라우저로 이 파일을 여세요: $f"; fi
