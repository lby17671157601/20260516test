import base64
import json
import os
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
DATA_DIR = ROOT / "data"
CAPTURES_DIR = DATA_DIR / "captures"
NOTES_DIR = DATA_DIR / "notes"


def ensure_dirs() -> None:
    for path in (STATIC_DIR, DATA_DIR, CAPTURES_DIR, NOTES_DIR):
        path.mkdir(parents=True, exist_ok=True)


def timestamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


class PrototypeHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/status":
            self._json_response(
                {
                    "ok": True,
                    "time": datetime.now().isoformat(),
                    "captures": self._list_capture_names(),
                    "notes": self._list_note_names(),
                }
            )
            return
        if parsed.path == "/api/files":
            qs = parse_qs(parsed.query)
            kind = qs.get("kind", ["captures"])[0]
            if kind == "notes":
                files = self._list_note_names()
            else:
                files = self._list_capture_names()
            self._json_response({"ok": True, "kind": kind, "files": files})
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/capture":
            self._save_capture()
            return
        if parsed.path == "/api/note":
            self._save_note()
            return
        self._json_response({"ok": False, "error": "Not found"}, status=HTTPStatus.NOT_FOUND)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length else b"{}"
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def _save_capture(self) -> None:
        try:
            payload = self._read_json_body()
            data_url = payload.get("image", "")
            label = payload.get("label", "capture")
            if not data_url.startswith("data:image/"):
                raise ValueError("Invalid image payload")
            header, encoded = data_url.split(",", 1)
            ext = "png"
            if "image/jpeg" in header:
                ext = "jpg"
            safe_label = "".join(ch if ch.isalnum() or ch in ("-", "_") else "-" for ch in label)[:40]
            filename = f"{timestamp()}-{safe_label or 'capture'}.{ext}"
            path = CAPTURES_DIR / filename
            path.write_bytes(base64.b64decode(encoded))
            self._json_response({"ok": True, "file": f"data/captures/{filename}"})
        except Exception as exc:
            self._json_response({"ok": False, "error": str(exc)}, status=HTTPStatus.BAD_REQUEST)

    def _save_note(self) -> None:
        try:
            payload = self._read_json_body()
            note = payload.get("note", "").strip()
            if not note:
                raise ValueError("Empty note")
            title = payload.get("title", "session-note")
            safe_title = "".join(ch if ch.isalnum() or ch in ("-", "_") else "-" for ch in title)[:40]
            filename = f"{timestamp()}-{safe_title or 'session-note'}.txt"
            path = NOTES_DIR / filename
            path.write_text(note, encoding="utf-8")
            self._json_response({"ok": True, "file": f"data/notes/{filename}"})
        except Exception as exc:
            self._json_response({"ok": False, "error": str(exc)}, status=HTTPStatus.BAD_REQUEST)

    def _list_capture_names(self) -> list[str]:
        return sorted([p.name for p in CAPTURES_DIR.glob("*") if p.is_file()], reverse=True)

    def _list_note_names(self) -> list[str]:
        return sorted([p.name for p in NOTES_DIR.glob("*") if p.is_file()], reverse=True)

    def _json_response(self, payload: dict, status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    ensure_dirs()
    host = os.environ.get("AR_PROTO_HOST", "127.0.0.1")
    port = int(os.environ.get("AR_PROTO_PORT", "8765"))
    server = ThreadingHTTPServer((host, port), PrototypeHandler)
    print(f"AR glasses prototype running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
