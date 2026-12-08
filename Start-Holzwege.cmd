@echo off
setlocal EnableExtensions
cd /d "%~dp0" || goto start_error

set "PY_EXE="
set "PY_ARGS="
set "BUNDLED_PYTHON=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"

rem Prefer the known bundled runtime, then a system Python 3.10 or newer.
if exist "%BUNDLED_PYTHON%" (
    "%BUNDLED_PYTHON%" -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
    if not errorlevel 1 set "PY_EXE=%BUNDLED_PYTHON%"
)
if not defined PY_EXE (
    py -3 -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
    if not errorlevel 1 (
        set "PY_EXE=py"
        set "PY_ARGS=-3"
    )
)
if not defined PY_EXE (
    python -c "import sys; sys.exit(sys.version_info < (3,10))" >nul 2>&1
    if not errorlevel 1 set "PY_EXE=python"
)
if not defined PY_EXE goto python_missing

if /I "%~1"=="--serve" goto serve
if /I "%~1"=="--check" goto check

rem Reuse the exact running workspace so browser-local work stays on one origin.
"%PY_EXE%" %PY_ARGS% "src\holzwege\server.py" --find-running >nul 2>&1
set "REUSE_CODE=%errorlevel%"
if %REUSE_CODE% GEQ 1 if %REUSE_CODE% LEQ 21 (
    set /a PORT=8764+REUSE_CODE
    goto reused
)

rem Choose a free loopback port so several project worktrees can coexist.
for /L %%P in (8765,1,8785) do (
    "%PY_EXE%" %PY_ARGS% -c "import socket; s=socket.socket(); s.bind(('127.0.0.1', %%P)); s.close()" >nul 2>&1
    if not errorlevel 1 (
        set "PORT=%%P"
        goto port_found
    )
)
echo Kein freier lokaler Port zwischen 8765 und 8785 gefunden.
exit /b 1

:port_found
set "HOLZWEGE_ROOT=%CD%"
rem Keep the local server running without leaving an extra terminal window open.
powershell.exe -NoProfile -NonInteractive -Command "$launchArgs = @(); if ($env:PY_ARGS) { $launchArgs += $env:PY_ARGS }; $launchArgs += @('src\holzwege\server.py', '--port', $env:PORT); Start-Process -FilePath $env:PY_EXE -ArgumentList $launchArgs -WorkingDirectory $env:HOLZWEGE_ROOT -WindowStyle Hidden | Out-Null"
if errorlevel 1 goto start_error

rem A different local website could answer on the port; inspect the service marker.
for /L %%N in (1,1,30) do (
    "%PY_EXE%" %PY_ARGS% "src\holzwege\server.py" --check-port %PORT% >nul 2>&1
    if not errorlevel 1 goto ready
    timeout /t 1 /nobreak >nul
)
echo Holzwege hat nicht rechtzeitig geantwortet.
echo Zur Fehlersuche: Start-Holzwege.cmd --serve %PORT%
exit /b 1

:reused
echo Bereits laufenden Holzwege-Server dieses Projektordners wiederverwenden.

:ready
start "" "http://127.0.0.1:%PORT%/"
echo Holzwege ist unter http://127.0.0.1:%PORT%/ erreichbar.
exit /b 0

:serve
set "PORT=%~2"
if not defined PORT set "PORT=8765"
"%PY_EXE%" %PY_ARGS% "src\holzwege\server.py" --port %PORT%
exit /b %errorlevel%

:check
echo Python: %PY_EXE% %PY_ARGS%
"%PY_EXE%" %PY_ARGS% -c "import sys;sys.path.insert(0,'src/holzwege');from server import data_status;print(data_status())"
exit /b %errorlevel%

:python_missing
echo Python 3.10 oder neuer wurde nicht gefunden.
echo Bitte Python installieren oder den Python-Pfad in dieser Datei pruefen.
exit /b 1

:start_error
echo Holzwege konnte nicht gestartet werden.
echo Bitte den Projektordner und die Fehlermeldung pruefen.
exit /b 1
