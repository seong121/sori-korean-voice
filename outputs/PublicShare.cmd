@echo off
cd /d "%~dp0"
set "PY=..\work\env\Scripts\python.exe"
"%PY%" -c "import requests;assert requests.get('http://127.0.0.1:8765/status',timeout=2).json()['ready']" 2>nul
if errorlevel 1 (
 echo Run Start.cmd first and wait for the models to load.
 pause
 exit /b 1
)
echo Keep this window open while sharing. Press Ctrl+C to stop.
"%PY%" -u public.py
pause
