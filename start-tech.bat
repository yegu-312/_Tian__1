@echo off
echo ========================================
echo    智慧鱼塘科技主题版 - 启动脚本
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

echo [信息] 正在启动智慧鱼塘科技主题版...
echo.

REM 启动后端（如果Java可用）
if not defined JAVA_MISSING (
    echo [1/2] 启动后端服务...
    start "AquaGuard Backend" cmd /k "cd /d backend && echo 正在启动Spring Boot... && mvn spring-boot:run"
    timeout /t 3 /nobreak >nul
) else (
    echo [1/2] 跳过后端启动（Java未安装）
)

REM 启动前端
echo [2/2] 启动前端科技主题界面...
start "AquaGuard Tech Frontend" cmd /k "cd /d frontend && echo 正在启动Vite开发服务器... && npm run dev"

echo.
echo ========================================
echo    启动完成！
echo ========================================
echo.
if not defined JAVA_MISSING (
    echo 后端：http://localhost:8080
) else (
    echo 后端：未启动（需要Java环境）
)
echo 前端：http://localhost:5173
echo.
echo 登录信息：
echo 养殖户：账号 farmer / 密码 123456
echo 管理员：账号 admin / 密码 123456
echo.
echo 科技主题特性：
echo - 深色科技界面
echo - 实时数据卡片
echo - 发光效果组件
echo - 响应式设计
echo.
echo 按任意键查看演示说明...
pause >nul

start "" "DESIGN_UPGRADE.md"
echo.
echo 演示说明已打开，请按任意键退出...
pause >nul