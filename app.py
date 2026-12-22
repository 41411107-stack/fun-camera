import base64
import binascii
import json
import os
import shutil
import sqlite3
import time
import webbrowser
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse


ROOT = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.join(ROOT, "app-files")
DB_PATH = os.path.join(ROOT, "database.db")
UPLOAD_DIR = os.path.join(ROOT, "uploads")


def move_to_trash(filepath):
    normalized_path = str(filepath).replace("\\", "/")
    if normalized_path.startswith("/uploads/"):
        src_path = os.path.join(UPLOAD_DIR, os.path.basename(normalized_path))
    elif os.path.isabs(filepath):
        src_path = filepath
    else:
        src_path = os.path.join(ROOT, filepath)

    if not os.path.exists(src_path):
        return

    trash_dir = os.path.join(UPLOAD_DIR, "_已刪除待清理")
    os.makedirs(trash_dir, exist_ok=True)
    filename = os.path.basename(src_path)
    dst_path = os.path.join(trash_dir, filename)
    if os.path.exists(dst_path):
        timestamp = str(int(time.time()))
        dst_path = os.path.join(trash_dir, "%s_%s" % (timestamp, filename))
        suffix = 1
        while os.path.exists(dst_path):
            dst_path = os.path.join(
                trash_dir, "%s_%s_%s" % (timestamp, suffix, filename)
            )
            suffix += 1
    shutil.move(src_path, dst_path)


def init_database():
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS scenes (
                scene_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                panorama_path TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS photos (
                photo_id INTEGER PRIMARY KEY AUTOINCREMENT,
                scene_id TEXT NOT NULL,
                image_path TEXT NOT NULL,
                capture_mode TEXT NOT NULL CHECK (capture_mode IN ('full', 'half')),
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (scene_id) REFERENCES scenes(scene_id) ON UPDATE CASCADE ON DELETE RESTRICT
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS comics (
                comic_id INTEGER PRIMARY KEY AUTOINCREMENT,
                photo_id INTEGER NOT NULL,
                dialogue TEXT NOT NULL,
                sort_order INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (photo_id) REFERENCES photos(photo_id) ON UPDATE CASCADE ON DELETE CASCADE
            )
        """)
        scene_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(scenes)").fetchall()
        }
        if "created_at" not in scene_columns:
            conn.execute(
                "ALTER TABLE scenes ADD COLUMN created_at TEXT NOT NULL "
                "DEFAULT CURRENT_TIMESTAMP"
            )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_photos_scene_id ON photos(scene_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_comics_photo_id ON comics(photo_id)")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS comic_exports (
                comic_export_id INTEGER PRIMARY KEY AUTOINCREMENT,
                image_path TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.commit()


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=APP_DIR, **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/comic/exports":
            with sqlite3.connect(DB_PATH) as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT comic_export_id, image_path, title, created_at "
                    "FROM comic_exports ORDER BY comic_export_id DESC"
                ).fetchall()
            self.send_json(200, [dict(row) for row in rows])
            return
        if parsed.path == "/api/photos":
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute("PRAGMA foreign_keys = ON")
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT photo_id, scene_id, image_path, capture_mode, created_at "
                    "FROM photos ORDER BY photo_id DESC"
                ).fetchall()
            self.send_json(200, [dict(row) for row in rows])
            return
        if parsed.path.startswith("/uploads/"):
            filename = os.path.basename(parsed.path)
            path = os.path.join(UPLOAD_DIR, filename)
            if os.path.isfile(path):
                self.send_response(200)
                content_type = "image/jpeg" if filename.lower().endswith(".jpg") else "image/png"
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(os.path.getsize(path)))
                self.end_headers()
                with open(path, "rb") as image:
                    self.wfile.write(image.read())
                return
            self.send_json(404, {"error": "Upload not found"})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/comic/export":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 50 * 1024 * 1024:
                    raise ValueError("漫畫資料無效或過大")
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                data_url = payload.get("image")
                if not isinstance(data_url, str) or not data_url.startswith("data:image/png"):
                    raise ValueError("漫畫圖片必須是 PNG")
                encoded = data_url.split(",", 1)[1]
                image_bytes = base64.b64decode(encoded, validate=True)
                stamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
                filename = "comic_" + stamp + ".png"
                path = os.path.join(UPLOAD_DIR, filename)
                with open(path, "xb") as image:
                    image.write(image_bytes)
                with sqlite3.connect(DB_PATH, timeout=10) as conn:
                    cursor = conn.execute(
                        "INSERT INTO comic_exports(image_path, title, created_at) "
                        "VALUES (?, ?, ?)",
                        ("/uploads/" + filename, str(payload.get("title", "奇幻漫畫")),
                         datetime.now().isoformat(timespec="seconds"))
                    )
                    export_id = cursor.lastrowid
                    conn.commit()
                self.send_json(201, {"comic_export_id": export_id, "image_path": "/uploads/" + filename})
            except (ValueError, binascii.Error) as exc:
                self.send_json(400, {"error": str(exc)})
            except Exception as exc:
                self.send_json(500, {"error": "%s: %s" % (type(exc).__name__, exc)})
            return
        if parsed.path != "/api/save-photo":
            self.send_json(404, {"error": "Not found"})
            return

        try:
            length_header = self.headers.get("Content-Length")
            if not length_header:
                raise ValueError("缺少 Content-Length 請求標頭")

            length = int(length_header)
            if length <= 0:
                raise ValueError("POST 請求內容為空")
            if length > 50 * 1024 * 1024:
                raise ValueError("照片資料過大，限制為 50MB")

            chunks = []
            remaining = length
            while remaining > 0:
                chunk = self.rfile.read(min(remaining, 1024 * 1024))
                if not chunk:
                    raise ConnectionError(
                        "請求提前中斷：預期 %d bytes，實際只讀取 %d bytes"
                        % (length, length - remaining)
                    )
                chunks.append(chunk)
                remaining -= len(chunk)

            payload = json.loads(b"".join(chunks).decode("utf-8"))
            data_url = payload.get("image")
            scene_id = str(payload.get("scene_id", "unknown"))
            capture_mode = str(payload.get("capture_mode", "full"))

            if not isinstance(data_url, str) or not data_url.startswith("data:image/"):
                raise ValueError("image 欄位必須是有效的 data:image/... Base64 字串")

            if "," not in data_url:
                raise ValueError("圖片資料缺少 Base64 的逗號分隔符")
            encoded = "".join(data_url.split(",", 1)[1].split())
            if not encoded:
                raise ValueError("Base64 圖片內容為空")
            image_bytes = base64.b64decode(encoded, validate=True)
            mime_type = data_url.split(";", 1)[0].lower()
            if mime_type == "data:image/png" and not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("照片資料不是有效的 PNG 格式")
            if mime_type == "data:image/jpeg" and not image_bytes.startswith(b"\xff\xd8"):
                raise ValueError("照片資料不是有效的 JPEG 格式")
            if mime_type not in ("data:image/png", "data:image/jpeg"):
                raise ValueError("不支援的圖片格式：%s" % mime_type)

            stamp = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
            extension = ".png" if mime_type == "data:image/png" else ".jpg"
            filename = "photo_" + stamp + extension
            path = os.path.join(UPLOAD_DIR, filename)
            try:
                with open(path, "xb") as image:
                    image.write(image_bytes)
            except Exception as exc:
                raise OSError("寫入 uploads 資料夾失敗：%s" % exc)

            try:
                with sqlite3.connect(DB_PATH, timeout=10) as conn:
                    conn.execute("PRAGMA foreign_keys = ON")
                    conn.execute(
                        "INSERT OR IGNORE INTO scenes"
                        "(scene_id, name, panorama_path, created_at) "
                        "VALUES (?, ?, ?, ?)",
                        (scene_id, payload.get("scene_name", scene_id),
                         payload.get("panorama_path", ""),
                         datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
                    )
                    cursor = conn.execute(
                        "INSERT INTO photos(scene_id, image_path, capture_mode, created_at) "
                        "VALUES (?, ?, ?, ?)",
                        (scene_id, "/uploads/" + filename, capture_mode,
                         datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
                    )
                    photo_id = cursor.lastrowid
            except Exception as exc:
                raise RuntimeError("SQLite 寫入失敗：%s" % exc)

            self.send_json(201, {
                "photo_id": photo_id,
                "scene_id": scene_id,
                "image_path": "/uploads/" + filename,
                "capture_mode": capture_mode
            })
        except (ValueError, ConnectionError, binascii.Error) as exc:
            self.send_json(400, {"error": "%s: %s" % (type(exc).__name__, exc)})
        except Exception as exc:
            self.send_json(500, {
                "error": "%s: %s" % (type(exc).__name__, exc)
            })

    def do_DELETE(self):
        parsed = urlparse(self.path)
        comic_prefix = "/api/comic/exports/"
        if parsed.path.startswith(comic_prefix):
            try:
                comic_export_id = int(parsed.path[len(comic_prefix):])
                with sqlite3.connect(DB_PATH, timeout=10) as conn:
                    row = conn.execute(
                        "SELECT image_path FROM comic_exports "
                        "WHERE comic_export_id = ?", (comic_export_id,)
                    ).fetchone()
                    if row is None:
                        self.send_json(404, {"error": "Comic not found"})
                        return
                    cursor = conn.execute(
                        "DELETE FROM comic_exports WHERE comic_export_id = ?",
                        (comic_export_id,)
                    )
                    if cursor.rowcount == 0:
                        self.send_json(404, {"error": "Comic not found"})
                        return
                    conn.commit()
                move_to_trash(row[0])
                self.send_json(200, {"deleted": comic_export_id})
            except (TypeError, ValueError):
                self.send_json(400, {"error": "Invalid comic_export_id"})
            except Exception as exc:
                self.send_json(500, {
                    "error": "%s: %s" % (type(exc).__name__, exc)
                })
            return

        prefix = "/api/photos/"
        if not parsed.path.startswith(prefix):
            self.send_json(404, {"error": "Not found"})
            return

        try:
            photo_id = int(parsed.path[len(prefix):])
            with sqlite3.connect(DB_PATH, timeout=10) as conn:
                conn.execute("PRAGMA foreign_keys = ON")
                row = conn.execute(
                    "SELECT image_path FROM photos WHERE photo_id = ?", (photo_id,)
                ).fetchone()
                if row is None:
                    self.send_json(404, {"error": "Photo not found"})
                    return
                cursor = conn.execute("DELETE FROM photos WHERE photo_id = ?", (photo_id,))
                if cursor.rowcount == 0:
                    self.send_json(404, {"error": "Photo not found"})
                    return
                conn.commit()
            move_to_trash(row[0])
            self.send_json(200, {"deleted": photo_id})
        except (TypeError, ValueError):
            self.send_json(400, {"error": "Invalid photo_id"})
        except Exception as exc:
            self.send_json(500, {"error": "%s: %s" % (type(exc).__name__, exc)})


if __name__ == "__main__":
    init_database()
    server = None
    port = None

    for candidate_port in range(8000, 8021):
        try:
            server = ThreadingHTTPServer(("0.0.0.0", candidate_port), AppHandler)
            port = candidate_port
            break
        except OSError as exc:
            print("連接埠 %d 已被佔用，嘗試下一個連接埠..." % candidate_port)

    if server is None:
        print("錯誤：8000 到 8020 之間沒有可用連接埠，伺服器未啟動。")
        raise SystemExit(1)

    url = "http://127.0.0.1:%d" % port
    print("伺服器已啟動：%s" % url)
    webbrowser.open_new_tab(url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n伺服器已停止。")
    finally:
        server.server_close()
