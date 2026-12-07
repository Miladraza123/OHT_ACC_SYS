@echo off
rem OHT Print Agent ka pehli dafa ka setup (Windows). Is file ko double-click karein.
cd /d "%~dp0"
echo.
echo === OHT Print Agent setup ===
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js nahi mila. Pehle https://nodejs.org se "LTS" lagayein, phir ye file dobara chalayein.
  pause
  exit /b 1
)
echo [1/3] Zaroori cheezein lag rahi hain (internet chahiye)...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo npm install nahi chala. Internet check karein aur dobara chalayein.
  pause
  exit /b 1
)
echo.
if not exist config.json (
  copy /y config.example.json config.json >nul
  echo [2/3] config.json bana di gayi hai. Ab usay Notepad mein kholkar app se copy kiya hua text paste karein
  echo        (Masters - Print Queue - Stations - Naya station), aur a4Printer / thermalPrinter ke naam likhein.
  notepad config.json
) else (
  echo [2/3] config.json pehle se hai.
)
echo.
echo Is computer ke printer ke naam:
node agent.mjs --list-printers
echo.
echo [3/3] Ab test page chalayein:   node agent.mjs --test-page
echo        Theek aaye to:           start-agent.bat  (aur har login par khud chalane ke liye install-startup-windows.bat)
echo.
pause
