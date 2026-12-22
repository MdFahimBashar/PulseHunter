@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3.14 -m venv .venv
  if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -c "import uvicorn,fastapi,sqlalchemy,pydantic_settings,psycopg" >nul 2>nul
if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -e .
  if errorlevel 1 goto failed
)
set "PYTHONPATH=%CD%\src"
echo Open http://127.0.0.1:8765/ in your browser. Press Ctrl+C to stop.
".venv\Scripts\python.exe" -m pulsehunter.operations.api --demo
if errorlevel 1 goto failed
exit /b 0
:failed
echo Could not start. Check Python 3.14, dependencies and port 8765. See README.md.
pause
exit /b 1
