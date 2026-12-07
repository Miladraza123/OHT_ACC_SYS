@echo off
rem Windows login par Print Agent khud chalne ke liye (Task Scheduler). Ek dafa chalayein.
cd /d "%~dp0"
schtasks /create /tn "OHT Print Agent" /tr "\"%~dp0start-agent.bat\"" /sc onlogon /rl limited /f
if %errorlevel%==0 (echo Ho gaya. Agli dafa login par Print Agent khud chalega.) else (echo Nahi ho saka - Command Prompt ko "Run as administrator" se kholkar dobara chalayein.)
pause
