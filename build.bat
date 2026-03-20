@echo off
title 建置 EXE
chcp 65001 > nul

echo ============================================
echo  URL 爬蟲與 404 檢測工具 - EXE 打包腳本
echo ============================================
echo.

:: 確認 Python 存在
python --version >nul 2>&1
if errorlevel 1 (
    echo [錯誤] 找不到 Python，請先安裝 Python 3。
    pause & exit /b 1
)

:: 確認 Node.js 存在
node --version >nul 2>&1
if errorlevel 1 (
    echo [警告] 找不到 Node.js。打包可以繼續，但 exe 執行時需要 Node.js v18+。
    echo.
)

:: 安裝 PyInstaller
echo [1/3] 確認 PyInstaller...
pip show pyinstaller >nul 2>&1
if errorlevel 1 (
    echo 正在安裝 PyInstaller...
    pip install pyinstaller -q
)
echo 完成。
echo.

:: 清理舊的 build/dist
if exist build rmdir /s /q build
if exist dist  rmdir /s /q dist

:: 打包
echo [2/3] 打包中...
pyinstaller --onefile --noconsole --name "URL爬蟲404檢測工具" gui.py
if errorlevel 1 (
    echo [錯誤] 打包失敗！
    pause & exit /b 1
)
echo 完成。
echo.

:: 複製 Node.js 腳本到 dist
echo [3/3] 複製 Node.js 腳本...
copy /y crawler.js dist\crawler.js > nul
copy /y checker.js dist\checker.js > nul
echo 完成。
echo.

echo ============================================
echo  打包成功！輸出位置：dist\
echo.
echo  dist\URL爬蟲404檢測工具.exe
echo  dist\crawler.js
echo  dist\checker.js
echo.
echo  注意：目標電腦需安裝 Node.js v18+
echo  下載：https://nodejs.org/
echo ============================================
pause
