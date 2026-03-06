import json
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent
PROFILE_PATH = ROOT / "data" / "ai_profiles.json"


class ColorfrontHandler(SimpleHTTPRequestHandler):
    def _send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/ai-profiles":
            try:
                if not PROFILE_PATH.exists():
                    self._send_json({"error": "Profile file missing."}, HTTPStatus.NOT_FOUND)
                    return
                payload = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
                self._send_json(payload, HTTPStatus.OK)
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        super().do_GET()

    def do_POST(self):
        if self.path == "/api/ai-profiles":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                body = self.rfile.read(length).decode("utf-8")
                payload = json.loads(body or "{}")
                if "profiles" not in payload:
                    self._send_json({"error": "Missing 'profiles' key."}, HTTPStatus.BAD_REQUEST)
                    return
                PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
                PROFILE_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
                self._send_json({"ok": True, "path": str(PROFILE_PATH)}, HTTPStatus.OK)
            except json.JSONDecodeError:
                self._send_json({"error": "Invalid JSON body."}, HTTPStatus.BAD_REQUEST)
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        self._send_json({"error": "Not found."}, HTTPStatus.NOT_FOUND)


def main():
    port = 8080
    server = ThreadingHTTPServer(("127.0.0.1", port), ColorfrontHandler)
    print(f"Serving Colorfront on http://127.0.0.1:{port}")
    print(f"Profiles API: http://127.0.0.1:{port}/api/ai-profiles")
    server.serve_forever()


if __name__ == "__main__":
    main()
