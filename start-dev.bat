@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

title AquaGuard Starter

echo ==========================================
echo    AquaGuard - Start All Services
echo ==========================================
echo.

rem ---------------- 0. Local paths ----------------
if not defined MYSQL_HOME set "MYSQL_HOME=D:\mysql-8.0.40-winx64"
set "MYSQLD=%MYSQL_HOME%\bin\mysqld.exe"
set "MYSQL_INI=%MYSQL_HOME%\my.ini"

rem ---------------- 1. MySQL ----------------
echo [1/3] Checking MySQL on port 3306 ...
call :port_open 3306
if not errorlevel 1 goto MYSQL_READY

echo   MySQL is not running, starting portable MySQL ...
if not exist "%MYSQLD%" (
    echo   [FAIL] mysqld.exe not found: %MYSQLD%
    echo          Set MYSQL_HOME to your MySQL directory and run again.
    echo.
    if not defined AQUA_NO_PAUSE pause >nul
    exit /b 1
)
if not exist "%MYSQL_INI%" (
    echo   [FAIL] my.ini not found: %MYSQL_INI%
    echo.
    if not defined AQUA_NO_PAUSE pause >nul
    exit /b 1
)

start "AquaGuard MySQL 3306" /min "%MYSQLD%" --defaults-file="%MYSQL_INI%" --console
echo   Waiting for MySQL on 3306 ...
set /a WAIT=0
:WAIT_MYSQL
ping -n 3 127.0.0.1 >nul
call :port_open 3306
if not errorlevel 1 goto MYSQL_READY
set /a WAIT+=1
if !WAIT! GEQ 30 (
    echo   [FAIL] MySQL did not open 3306 within 60s.
    echo          Check the MySQL window or the data directory error log.
    echo.
    if not defined AQUA_NO_PAUSE pause >nul
    exit /b 1
)
goto WAIT_MYSQL

:MYSQL_READY
echo   [ OK ] MySQL is listening on 3306.
echo.

rem ---------------- 2. Backend ----------------
echo [2/3] Checking backend on port 8080 ...
call :port_open 8080
if not errorlevel 1 (
    echo   [SKIP] Port 8080 already in use, backend assumed running.
    goto FRONTEND
)

if not exist "backend\target\fished-0.0.1-SNAPSHOT.jar" (
    echo   [FAIL] Jar not found: backend\target\fished-0.0.1-SNAPSHOT.jar
    echo          Build it once:  cd backend  ^&^&  mvnw.cmd package -DskipTests
    echo          mvnw.cmd is the bundled Maven wrapper, no Maven install needed.
    echo.
    if not defined AQUA_NO_PAUSE pause >nul
    exit /b 1
)

echo   Starting backend jar ...
start "AquaGuard Backend 8080" /D "%~dp0backend" cmd /k "java -jar target\fished-0.0.1-SNAPSHOT.jar"

echo   Waiting for backend on 8080 ...
set /a WAIT=0
:BACKEND_WAIT
ping -n 3 127.0.0.1 >nul
call :port_open 8080
if not errorlevel 1 goto BACKEND_READY
set /a WAIT+=1
if !WAIT! GEQ 30 (
    echo   [WARN] Backend did not open 8080 within 60s.
    echo          Check the backend window for startup errors.
    goto FRONTEND
)
goto BACKEND_WAIT

:BACKEND_READY
echo   [ OK ] Backend is up on http://localhost:8080
echo.

rem ---------------- 3. Frontend ----------------
:FRONTEND
echo [3/3] Checking frontend on port 5173 ...
call :port_open 5173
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
        if not defined AQUA_NO_PAUSE pause >nul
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
echo   Login accounts: see docs folder
echo.
if not defined AQUA_NO_PAUSE (
    echo   Press any key to open the browser ...
    pause >nul
)
if not defined AQUA_NO_BROWSER start "" http://localhost:5173
exit /b 0

rem ---------------- helpers ----------------
:port_open
netstat -ano | findstr /C:":%1" | findstr /C:"LISTENING" >nul
exit /b %errorlevel%
