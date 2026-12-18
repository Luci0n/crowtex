"""Local CrowTex preview. Run python tools/preview.py [--bind LAN_ADDRESS]."""
import argparse
import painter
import hashlib
import io
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ASSET = re.compile(r'((?:src|href)=")([\w./-]+\.(?:js|css))(?:\?v=[^"]*)?"')


def revision():
    # Only stat files on polls. Hash their contents when building the page.
    paths = [ROOT / "index.html", *ROOT.glob("*.js"), *ROOT.glob("*.css")]
    for directory in ("src", "styles"):
        paths.extend((ROOT / directory).rglob("*.js"))
        paths.extend((ROOT / directory).rglob("*.css"))
    stamp = [(p.name, p.stat().st_mtime_ns) for p in sorted(paths)]
    return hashlib.sha256(str(stamp).encode()).hexdigest()[:16]


def page():
    def version(match):
        path = match[2]
        key = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:16]
        return f'{match[1]}{path}?v={key}"'

    tag = revision()
    html = ASSET.sub(version, (ROOT / "index.html").read_text("utf8"))
    script = f'<script defer src="tools/preview-update.js" data-revision="{tag}"></script>'
    return html.replace("</body>", script + "</body>").encode()


class Preview(SimpleHTTPRequestHandler):
    def do_POST(self):
        painter.handle(self)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        route = urlsplit(self.path).path
        if route in ("/", "/index.html", "/preview-local.html", "/__revision"):
            check = route == "/__revision"
            data = revision().encode() if check else page()
            if not check and painter.AVAILABLE and self.client_address[0]=="127.0.0.1":
                data = data.replace(b'<script defer src="tools/preview-update.js"', b'<script defer data-painter src="tools/preview-update.js"')
            self.send_response(200)
            self.send_header("Content-Type", ("text/plain" if check else "text/html") + "; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            return io.BytesIO(data)
        file = Path(self.translate_path(self.path)).resolve()
        if file.is_relative_to(ROOT) and file.is_file():
            rel = file.relative_to(ROOT)
            if rel.parts[0] in ("assets", "styles", "src") or rel.as_posix() in (
                "session.js", "workspace.css", "workspace.js", "marker-font.js",
                "version.json", "tools/preview-update.js",
            ):
                # Ignore conditional headers left over from the old static server.
                del self.headers["If-Modified-Since"]
                return super().send_head()
        self.send_error(404)
        return None


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bind", action="append")
    parser.add_argument("--port", type=int, default=5186)
    args = parser.parse_args()
    def handler(*a, **kw):
        return Preview(*a, directory=str(ROOT), **kw)
    servers = [ThreadingHTTPServer((address, args.port), handler) for address in (args.bind or ["127.0.0.1"])]
    for server in servers[1:]:
        threading.Thread(target=server.serve_forever, daemon=True).start()
    servers[0].serve_forever()
