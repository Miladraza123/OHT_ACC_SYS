@echo off
rem OHT Print Agent chalaye (Windows). Is file ko double-click karein, ya install-startup-windows.bat se har login par khud chalwayein.
cd /d "%~dp0"
:loop
node agent.mjs
echo Agent ruk gaya, 5 second baad dobara...
timeout /t 5 /nobreak >nul
goto loop
