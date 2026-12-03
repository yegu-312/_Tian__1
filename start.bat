@echo off
chcp 65001 >nul
title AquaGuard 智慧鱼塘 - 启动器

cd /d "%~dp0"

echo ========================================
echo     智慧鱼塘管理系统 - 启动器
echo ========================================
echo.

REM 检查Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo [错误] Node.js未找到，请先安装Node.js
    pause
    exit /b 1
)

REM 检查Java
where java >nul 2>nul
if errorlevel 1 (
    echo [警告] Java未找到，只能启动前端
    set JAVA_MISSING=1
)

echo [信息] 正在启动智慧鱼塘系统...
echo.

REM 1. 检查并安装前端依赖
echo [1/3] 准备前端...
cd frontend
if not exist "node_modules\" (
    echo     安装依赖包...
    call npm install
    if errorlevel 1 (
        echo [错误] npm install 失败
        cd ..
        pause
        exit /b 1
    )
) else (
    echo     依赖已安装
)
cd ..

REM 2. 启动后端（如果Java可用）
if not defined JAVA_MISSING (
    echo [2/3] 启动后端服务...
    if exist "backend\target\fished-0.0.1-SNAPSHOT.jar" (
        start "AquaGuard Backend" cmd /k "cd backend && echo 正在启动Spring Boot... && java -jar target\fished-0.0.1-SNAPSHOT.jar"
        timeout /t 5 /nobreak >nul
        echo     后端已启动 (端口 8080)
    ) else (
        echo [警告] 后端JAR文件不存在，跳过后端启动
        echo     如果需要后端，请在backend目录运行: mvn package
    )
) else (
    echo [2/3] 跳过后端启动 (Java未安装)
)

REM 3. 启动前端
echo [3/3] 启动前端界面...
start "AquaGuard Frontend" cmd /k "cd frontend && echo 正在启动Vite开发服务器... && npm run dev"

timeout /t 3 /nobreak >nul

echo.
echo ========================================
echo     启动完成！
echo ========================================
echo.

if not defined JAVA_MISSING (
    echo 后端API: http://localhost:8080
) else (
    echo 后端API: 未启动 (需要Java环境)
)

echo 前端界面: http://localhost:5173
echo.
echo 登录账号:
echo 养殖户: farmer / 123456
echo 管理员: admin / 123456
echo.
echo 科技主题特性:
echo - 深色科技界面
echo - 实时数据卡片
echo - 发光效果组件
echo - 响应式设计
echo.
echo 按任意键打开浏览器访问...
pause >nul

start http://localhost:5173
echo.
echo 浏览器已打开，按任意键退出...
pause >nul