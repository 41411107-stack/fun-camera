#!/bin/bash
set -e

cd "$(dirname "$0")"

PYTHON_CMD=""

if command -v python3 >/dev/null 2>&1; then
    if python3 -c "import sys" >/dev/null 2>&1; then
        PYTHON_CMD="python3"
    fi
fi

if [ -z "$PYTHON_CMD" ]; then
    for PYTHON_PATH in \
        "$HOME/anaconda3/bin/python" \
        "$HOME/miniconda3/bin/python" \
        "/opt/anaconda3/bin/python" \
        "/opt/miniconda3/bin/python" \
        "/opt/homebrew/anaconda3/bin/python" \
        "/opt/homebrew/miniconda3/bin/python"; do
        if [ -x "$PYTHON_PATH" ]; then
            if "$PYTHON_PATH" -c "import sys" >/dev/null 2>&1; then
                PYTHON_CMD="$PYTHON_PATH"
                break
            fi
        fi
    done
fi

if [ -z "$PYTHON_CMD" ]; then
    echo "未找到可用的 Python 3。"
    echo "請安裝 Python 3、Anaconda 或 Miniconda 後，再次執行此 start.command。"
    exit 1
fi

echo "正在啟動伺服器；app.py 會開啟實際可用連接埠的瀏覽器頁面。"
"$PYTHON_CMD" app.py
