@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "PYTHON_CMD="
set "PYTHON_ARGS="

rem 1. 可攜式 Python（最高優先）
if exist "%CD%\python_embed\python.exe" (
    "%CD%\python_embed\python.exe" -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PYTHON_CMD=%CD%\python_embed\python.exe"
)

rem 2. 系統 python / py，略過 WindowsApps 假捷徑
if not defined PYTHON_CMD (
    for /f "delims=" %%P in ('where python.exe 2^>nul') do (
        echo %%P | find /i "WindowsApps" >nul
        if errorlevel 1 (
            if not defined PYTHON_CMD (
                "%%P" -c "import sys" >nul 2>&1
                if not errorlevel 1 set "PYTHON_CMD=%%P"
            )
        )
    )
)

if not defined PYTHON_CMD (
    where py.exe >nul 2>&1
    if not errorlevel 1 (
        py.exe -3 -c "import sys" >nul 2>&1
        if not errorlevel 1 (
            set "PYTHON_CMD=py.exe"
            set "PYTHON_ARGS=-3"
        )
    )
)

rem 3. 常見的 Anaconda / Miniconda 路徑
if not defined PYTHON_CMD (
    for %%P in (
        "%USERPROFILE%\anaconda3\python.exe"
        "%USERPROFILE%\miniconda3\python.exe"
        "C:\ProgramData\anaconda3\python.exe"
        "C:\ProgramData\miniconda3\python.exe"
    ) do (
        if exist %%P (
            if not defined PYTHON_CMD (
                %%P -c "import sys" >nul 2>&1
                if not errorlevel 1 set "PYTHON_CMD=%%P"
            )
        )
    )
)

if not defined PYTHON_CMD (
    echo.
    echo 未找到可用的 Python。
    echo 請安裝 Python 3（建議勾選 Add Python to PATH），或將可攜式 Python 放在：
    echo %CD%\python_embed\python.exe
    echo.
    echo 安裝完成後，再次執行此 start.bat。
    pause
    exit /b 1
)

echo 正在啟動伺服器；app.py 會開啟實際可用連接埠的瀏覽器頁面。
"%PYTHON_CMD%" %PYTHON_ARGS% app.py

if errorlevel 1 (
    echo.
    echo 伺服器已結束或啟動失敗，請確認 app.py 可正常執行。
    pause
)
endlocal
