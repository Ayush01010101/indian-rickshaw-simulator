@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\vite\bin\vite.js" (
  echo Install Node.js and run npm install in this folder first.
  pause
  exit /b 1
)
if exist "C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1216-1161-0_26.1216.1161.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe" set "PATH=C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1216-1161-0_26.1216.1161.0_x64__3k8sg7r9htsxt\dependencies\node\bin;%PATH%"
where.exe node.exe >nul 2>nul
if not errorlevel 1 (
  node.exe node_modules\vite\bin\vite.js --host 127.0.0.1 --open
) else (
  powershell.exe -NoProfile -Command "$package=Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime' | Select-Object -First 1; if($package){$node=Join-Path $package.InstallLocation 'dependencies\node\bin\node.exe'; if(Test-Path -LiteralPath $node){ & $node node_modules\vite\bin\vite.js --host 127.0.0.1 --open; exit $LASTEXITCODE }}; Write-Host 'Please install Node.js 22 or newer.'; exit 1"
)
if errorlevel 1 pause


