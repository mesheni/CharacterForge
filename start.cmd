@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

set "MODE=%~1"
if "%MODE%"=="" set "MODE=dev"

where node >nul 2>nul
if errorlevel 1 goto no_node

where npm.cmd >nul 2>nul
if errorlevel 1 goto no_npm

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR goto no_node
if %NODE_MAJOR% LSS 22 goto old_node

if /i "%MODE%"=="help" goto usage
if /i "%MODE%"=="-h" goto usage
if /i "%MODE%"=="--help" goto usage
if /i "%MODE%"=="install" goto install
if /i "%MODE%"=="dev" goto prepare
if /i "%MODE%"=="build" goto prepare
if /i "%MODE%"=="preview" goto prepare
if /i "%MODE%"=="test" goto prepare
if /i "%MODE%"=="e2e" goto prepare
goto bad_mode

:prepare
if exist "node_modules" goto dispatch
echo Устанавливаю зависимости...
call npm.cmd ci
if errorlevel 1 goto failed

:dispatch
if /i "%MODE%"=="dev" goto dev
if /i "%MODE%"=="build" goto build
if /i "%MODE%"=="preview" goto preview
if /i "%MODE%"=="test" goto test
if /i "%MODE%"=="e2e" goto e2e
goto bad_mode

:dev
call npm.cmd run dev -- --open
goto done

:build
call npm.cmd run build
goto done

:preview
call npm.cmd run build
if errorlevel 1 goto failed
call npm.cmd exec -- vite preview --host 127.0.0.1 --open
goto done

:test
call npm.cmd test
goto done

:e2e
call npx.cmd playwright install chromium
if errorlevel 1 goto failed
call npm.cmd run test:e2e
goto done

:install
call npm.cmd ci
goto done

:done
if errorlevel 1 goto failed
exit /b 0

:usage
echo Использование: start.cmd [режим]
echo.
echo   dev      запустить сервер разработки и открыть браузер (по умолчанию)
echo   preview  собрать проект и открыть готовую версию
echo   build    собрать статическую версию в dist/
echo   test     запустить юнит-тесты
echo   e2e      запустить сквозные тесты Playwright
echo   install  переустановить зависимости
echo   help     показать эту справку
echo.
echo Примеры:
echo   start.cmd
echo   start.cmd preview
echo   start.cmd e2e
if defined BAD_MODE exit /b 2
exit /b 0

:bad_mode
set "BAD_MODE=1"
echo Неизвестный режим: %MODE%
echo.
goto usage

:no_node
echo Node.js не найден. Установите Node.js 24 LTS: https://nodejs.org/en/download
pause
exit /b 1

:no_npm
echo npm не найден. Переустановите Node.js вместе с npm.
pause
exit /b 1

:old_node
echo Нужен Node.js 22 или новее, установлен:
node --version
echo Обновите Node.js: https://nodejs.org/en/download
pause
exit /b 1

:failed
echo.
echo Команда завершилась с ошибкой.
pause
exit /b 1
