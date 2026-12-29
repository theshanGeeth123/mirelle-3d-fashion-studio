@echo off
setlocal
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
    echo Please install Node.js 22 or 24. Then open this file again.
    goto failed
)
echo Preparing MIRELLE Maison 23.0 from the local project files...
node.exe "tools\quick-open.mjs"
if errorlevel 1 goto failed
start "" "%~dp0portable\MIRELLE-Maison.html"
popd
exit /b 0
:failed
echo See START-HERE.md for setup instructions.
popd
pause
exit /b 1
