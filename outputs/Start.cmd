@echo off
cd /d "%~dp0"
set "PY=..\work\env\Scripts\python.exe"
"%PY%" -c "import requests;assert 'ready' in requests.get('http://127.0.0.1:8765/status',timeout=2).json()" 2>nul
if not errorlevel 1 (
 start "" "http://127.0.0.1:8765/"
 exit /b
)
echo Loading Qwen3 models. Please keep this window open.
"%PY%" -u server.py --open
pause
