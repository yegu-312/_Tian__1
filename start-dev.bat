@echo off
title 智慧鱼塘 · 开发环境启动器
cd /d "%~dp0"

set "MYSQL_HOME=D:\mysql-8.0.40-winx64"
set "MYSQL_INI=%MYSQL_HOME%\my.ini"
set "JAR=target\fished-0.0.1-SNAPSHOT.jar"

echo ================================================
echo   智慧鱼塘 · 一键启动  MySQL -^> 后端 -^> 前端
echo ================================================
echo.

if /i "%~1"=="/check" goto CHECK_ONLY

rem ---------------- 1. MySQL ----------------
echo [1/3] MySQL (3306)
call :port_up 3306
if not errorlevel 1 (
    echo       已在运行，跳过
) else (
    if not exist "%MYSQL_HOME%\bin\mysqld.exe" (
        echo       [X] 找不到 mysqld：%MYSQL_HOME%\bin\mysqld.exe
        echo           请修改本文件顶部的 MYSQL_HOME
        goto FAIL
    )
    echo       启动中（窗口最小化，勿关）...
    start "MySQL 3306" /min "%MYSQL_HOME%\bin\mysqld.exe" --defaults-file="%MYSQL_INI%"
    call :wait_port 3306 40
    if errorlevel 1 (
        echo       [X] 40 秒内 3306 未监听，去看最小化的 MySQL 窗口报错
        goto FAIL
    )
    echo       OK
)
echo.

rem ---------------- 2. 后端 ----------------
echo [2/3] 后端 (8080)
call :port_up 8080
if not errorlevel 1 (
    echo       8080 已占用，后端可能已在运行，跳过
    goto FRONT
)
pushd "%~dp0backend"
if not exist "%JAR%" (
    echo       [X] 找不到 backend\%JAR%
    echo           先在 IDEA 里 Build 一次（或 mvn package）再来
    popd
    goto FAIL
)
start "Backend 8080" cmd /k "java -jar %JAR%"
popd
echo       已在新窗口启动，等它打印 Started FishedApplication
echo.

:FRONT
rem ---------------- 3. 前端 ----------------
echo [3/3] 前端 (5173)
call :port_up 5173
if not errorlevel 1 (
    echo       5173 已占用，前端可能已在运行，跳过
    goto DONE
)
pushd "%~dp0frontend"
if not exist "node_modules" (
    echo       [!] 缺 node_modules，先装依赖 ...
    call npm install
    if errorlevel 1 (
        echo       [X] npm install 失败
        popd
        goto FAIL
    )
)
start "Frontend 5173" cmd /k npm run dev
popd
echo.

:DONE
echo ================================================
echo   已全部拉起
echo     前端  http://localhost:5173
echo     后端  http://localhost:8080
echo     登录  admin / 123456
echo.
echo   改了 Java 代码需重新 Build 出 jar
echo   本脚本启动的是 target 下已打好的包
echo ================================================
echo.
pause
exit /b 0

rem ================= 子程序 =================
:port_up
netstat -ano | findstr /C:":%~1 " | findstr /C:"LISTENING" >nul
exit /b %errorlevel%

:wait_port
set /a _n=0
:wp_loop
timeout /t 1 /nobreak >nul
netstat -ano | findstr /C:":%~1 " | findstr /C:"LISTENING" >nul
if not errorlevel 1 exit /b 0
set /a _n+=1
if %_n% GEQ %~2 exit /b 1
goto wp_loop

:CHECK_ONLY
echo [check] 当前目录 : %~dp0
if exist "%MYSQL_HOME%\bin\mysqld.exe" (echo [check] mysqld       OK) else (echo [check] mysqld       MISSING)
if exist "%MYSQL_INI%"                   (echo [check] my.ini       OK) else (echo [check] my.ini       MISSING)
if exist "%~dp0backend\%JAR%"            (echo [check] backend jar  OK) else (echo [check] backend jar  MISSING)
if exist "%~dp0frontend\package.json"    (echo [check] package.json OK) else (echo [check] package.json MISSING)
if exist "%~dp0frontend\node_modules"    (echo [check] node_modules OK) else (echo [check] node_modules MISSING)
echo [check] 只检查，不启动任何服务
exit /b 0

:FAIL
echo.
echo 启动已中止。
pause
exit /b 1
