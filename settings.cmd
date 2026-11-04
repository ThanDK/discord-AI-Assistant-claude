@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0discord-bot.ps1" settings
if errorlevel 1 pause
