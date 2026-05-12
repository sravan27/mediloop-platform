@echo off
REM 🚀 Mediloop Local Supabase Setup Script (Windows)
REM This script automates the setup of local Supabase for development

echo.
echo 🏥 Mediloop - Local Supabase Setup
echo ====================================
echo.

REM Check if Docker is running
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Docker is not running!
    echo    Please start Docker Desktop and try again.
    exit /b 1
)

echo ✅ Docker is running

REM Check if Supabase CLI is installed
where supabase >nul 2>&1
if %errorlevel% neq 0 (
    echo ⚠️  Supabase CLI not found
    echo    Installing Supabase CLI...
    npm install -g supabase
    echo ✅ Supabase CLI installed
) else (
    echo ✅ Supabase CLI found
)

REM Initialize Supabase (if not already initialized)
if not exist "supabase\config.toml" (
    echo.
    echo 📦 Initializing Supabase...
    supabase init
    echo ✅ Supabase initialized
) else (
    echo ✅ Supabase already initialized
)

REM Start Supabase
echo.
echo 🚀 Starting local Supabase services...
echo    (This may take a minute on first run as Docker downloads images)
echo.

supabase start

echo.
echo 🎉 Setup Complete!
echo.
echo Next steps:
echo   1. Run 'npm run dev' to start your app
echo   2. Open http://localhost:54323 for Supabase Studio
echo   3. Open http://localhost:54324 for email testing (Inbucket)
echo.
echo Your app will automatically use local Supabase when running on localhost!
echo.
echo To stop Supabase later, run: supabase stop
echo.

pause
