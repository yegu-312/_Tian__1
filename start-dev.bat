@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

title AquaGuard Starter

echo ==========================================
echo    AquaGuard - Start All Services
echo ==========================================
echo.

rem ---------------- 1. MySQL ----------------
echo [1/3] Checking MySQL on port 3306 ...
netstat -ano | findstr /C:":3306" | findstr /C:"LISTENING" >nul
if errorlevel 1 (
    echo   [FAIL] MySQL is not running on port 3306.
    echo          Start MySQL first, then run this script again.
    echo.
    pause
    exit /b 1
)
echo   [ OK ] MySQL is listening on 3306.
echo.

rem ---------------- 2. Backend ----------------
echo [2/3] Checking backend on port 8080 ...
netstat -ano | findstr /C:":8080" | findstr /C:"LISTENING" >nul
if not errorlevel 1 (
    echo   [SKIP] Port 8080 already in use, backend assumed running.
    goto FRONTEND
)

if not exist "backend\target\fished-0.0.1-SNAPSHOT.jar" (
    echo   [FAIL] Jar not found: backend\target\fished-0.0.1-SNAPSHOT.jar
    echo          Build it once:  cd backend  ^&^&  mvnw.cmd package -DskipTests
    echo          mvnw.cmd is the bundled Maven wrapper, no Maven install needed.
    echo.
    pause
    exit /b 1
)

echo   Starting backend jar ...
start "AquaGuard Backend 8080" /D "%~dp0backend" cmd /k "java -jar target\fished-0.0.1-SNAPSHOT.jar"

echo   Waiting for backend on 8080 ...
set /a WAIT=0
:BACKEND_WAIT
ping -n 3 127.0.0.1 >nul
netstat -ano | findstr /C:":8080" | findstr /C:"LISTENING" >nul
if not errorlevel 1 goto BACKEND_READY
set /a WAIT+=1
if !WAIT! GEQ 30 (
    echo   [WARN] Backend did not open 8080 within 60s. Check its window for errors.
    goto FRONTEND
)
goto BACKEND_WAIT

:BACKEND_READY
echo   [ OK ] Backend is up on http://localhost:8080
echo.

rem ---------------- 3. Frontend ----------------
:FRONTEND
echo [3/3] Checking frontend on port 5173 ...
netstat -ano | findstr /C:":5173" | findstr /C:"LISTENING" >nul
if not errorlevel 1 (
    echo   [SKIP] Port 5173 already in use, frontend assumed running.
    goto DONE
)

if not exist "frontend\node_modules\" (
    echo   node_modules missing, running npm install ...
    pushd frontend
    call npm install
    if errorlevel 1 (
        echo   [FAIL] npm install failed.
        popd
        pause
        exit /b 1
    )
    popd
)

start "AquaGuard Frontend 5173" /D "%~dp0frontend" cmd /k "npm run dev"
echo   [ OK ] Frontend launching on http://localhost:5173
echo.

:DONE
echo ==========================================
echo    All services ready
echo ==========================================
echo.
echo   MySQL     : localhost:3306
echo   Backend   : http://localhost:8080
echo   Frontend  : http://localhost:5173
echo.
echo   Login:
echo     farmer / 123456   (farmer)
echo     admin  / 123456   (admin)
echo.
echo   Press any key to open the browser ...
pause >nul

start http://localhost:5173

echo.
echo   Browser opened. You can close this window.
pause
endlocal
