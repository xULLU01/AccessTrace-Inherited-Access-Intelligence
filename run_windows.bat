@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Creating local Python environment...
  py -3 -m venv .venv
  if errorlevel 1 goto :failed
)
call ".venv\Scripts\activate.bat"
python -c "import flask, networkx" >nul 2>&1
if errorlevel 1 (
  echo Installing Python requirements into .venv...
  python -m pip install -r requirements.txt
  if errorlevel 1 goto :failed
)
python -m accesstrace.app
goto :eof
:failed
echo Setup failed. Confirm Python 3.10+ and pip are available, then see README.md.
pause
