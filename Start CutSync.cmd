@echo off
setlocal
pushd "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 LTS and Python 3.12 or uv. See README.md.
  goto fail
)
node -e "fetch('http://127.0.0.1:4811/api/status',{signal:AbortSignal.timeout(2200)}).then(r=>r.json()).then(j=>process.exit(typeof j.vision==='boolean'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4811"
  popd
  exit /b 0
)
if not exist "node_modules\express\package.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto fail
)
if not exist ".venv\Scripts\python.exe" (
  call npm run setup
  if errorlevel 1 goto fail
)
".venv\Scripts\python.exe" -c "import vision.app" >nul 2>&1
if errorlevel 1 (
  call npm run setup
  if errorlevel 1 goto fail
)
if not exist "dist\index.html" (
  call npm run build
  if errorlevel 1 goto fail
)
echo Keep this window open while using CutSync. Press Ctrl+C to stop.
node server/index.mjs --open
if errorlevel 1 goto fail
popd
exit /b 0
:fail
echo CutSync could not start. Check the messages above.
pause
popd
exit /b 1
