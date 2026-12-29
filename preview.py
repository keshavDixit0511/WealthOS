"""Serve the locally exported browser app and downloadable builds."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import os
import sys

root = Path(__file__).resolve().parent
downloads = Path(os.environ.get("WEALTH_DOWNLOADS", root.parent / "wealth-downloads"))

class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(root / "dist"), **kwargs)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path.startswith("/downloads/"):
            name = unquote(path.removeprefix("/downloads/"))
            if name not in {"wealth-os-source.zip", "wealth-os.apk"}:
                self.send_error(404)
                return
            file = downloads / name
            if not file.is_file():
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/zip" if name.endswith(".zip") else "application/vnd.android.package-archive")
            self.send_header("Content-Length", str(file.stat().st_size))
            self.send_header("Content-Disposition", f'attachment; filename="{name}"')
            self.end_headers()
            with file.open("rb") as opened:
                self.copyfile(opened, self.wfile)
            return
        if path.rstrip("/") in {"/study", "/plans", "/history", "/dashboard", "/plan", "/track", "/insights", "/more"}:
            self.path = "/"
        super().do_GET()

if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", int(sys.argv[1]) if len(sys.argv) > 1 else 3000), PreviewHandler).serve_forever()
