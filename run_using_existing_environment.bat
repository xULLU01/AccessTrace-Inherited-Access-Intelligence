@echo off
setlocal
cd /d "%~dp0"
if defined ACCESS_TRACE_PYTHON (
  set "AT_PYTHON=%ACCESS_TRACE_PYTHON%"
) else if exist "%~dp0.venv\Scripts\python.exe" (
  set "AT_PYTHON=%~dp0.venv\Scripts\python.exe"
) else if exist "%USERPROFILE%\Desktop\ACCESSTRACE\.venv\Scripts\python.exe" (
  set "AT_PYTHON=%USERPROFILE%\Desktop\ACCESSTRACE\.venv\Scripts\python.exe"
) else (
  echo No existing AccessTrace Python environment was found.
  echo Starting the standard project-local setup instead...
  call "%~dp0run_windows.bat"
  exit /b
)
if not exist "%AT_PYTHON%" (
  echo Python executable not found: %AT_PYTHON%
  echo Set ACCESS_TRACE_PYTHON to the correct python.exe or use run_windows.bat.
  pause
  exit /b 1
)
"%AT_PYTHON%" -c "import flask, networkx" >nul 2>&1
if errorlevel 1 (
  echo The selected environment is missing Flask or NetworkX.
  echo Run: "%AT_PYTHON%" -m pip install -r requirements.txt
  pause
  exit /b 1
)
"%AT_PYTHON%" -m accesstrace.app
