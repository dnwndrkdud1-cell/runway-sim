@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo dist\index.html 파일이 없습니다.
  echo README.md의 "직접 빌드"를 따라 만들거나 압축을 다시 풀어 주세요.
  pause
  exit /b 1
)
echo RUNWAY를 기본 브라우저로 엽니다. 이 창은 닫혀도 됩니다.
start "" "%~dp0dist\index.html"
exit /b 0
