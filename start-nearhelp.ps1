# NearHelp Local Launcher (Starts Flask Backend + Vite Frontend)
Write-Host "Starting NEARHELP Backend (port 5000) and Frontend (port 5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "python -m backend.run"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "npm run dev"
