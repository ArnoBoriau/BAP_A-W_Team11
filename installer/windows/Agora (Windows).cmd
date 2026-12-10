@echo off
rem Agora on Windows: double-click. The game and everything else are in the
rem folder Agora.app next to this file (the Mac app; on Windows just a folder).
rem windows\launch.ps1 in there gets Node.js and starts Agora.
set "LAUNCH=%~dp0Agora.app\Contents\Resources\windows\launch.ps1"
if not exist "%LAUNCH%" goto unzipped
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%LAUNCH%"
exit /b

:unzipped
rem Opened from inside the zip: Windows took this file out on its own.
echo Unzip Agora first: right-click the zip, choose Extract All.
echo Then double-click "Agora (Windows)" in the folder that comes out.
pause
exit /b 1
