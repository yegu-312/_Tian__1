@echo off
chcp 65001 >nul
title AquaGuard 科技主题前端

cd /d "%~dp0"

echo ========================================
echo     智慧鱼塘科技主题 - 纯前端启动
echo ========================================
echo.

REM 检查Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo [错误] Node.js未找到，请先安装Node.js
    pause
    exit /b 1
)

echo [信息] 正在启动科技主题前端...
echo.

REM 进入前端目录
cd frontend

REM 检查并安装依赖
if not exist "node_modules\" (
    echo [1/3] 安装依赖包...
    call npm install
    if errorlevel 1 (
        echo [错误] npm install 失败
        pause
        exit /b 1
    )
    echo     依赖安装完成
) else (
    echo [1/3] 依赖已安装
)

echo [2/3] 启动开发服务器...
start "AquaGuard Tech Frontend" cmd /k "echo 正在启动Vite开发服务器... && npm run dev"

timeout /t 3 /nobreak >nul

echo [3/3] 启动完成！
echo.
echo ========================================
echo     科技主题前端已启动
echo ========================================
echo.
echo 访问地址: http://localhost:5173
echo.
echo 登录账号:
echo 养殖户: farmer / 123456
echo 管理员: admin / 123456
echo.
echo 演示模式说明:
echo - 使用模拟数据展示界面效果
echo - 所有数据均为演示数据
echo - 科技主题功能完整展示
echo.
echo 按任意键打开浏览器...
pause >nul

start http://localhost:5173
echo.
echo 浏览器已打开，前端演示模式运行中
echo 按任意键退出...
pause >nul