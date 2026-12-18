"""Optional desktop publisher. Only trusted CrowTex code supplies graph XML."""
import io
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import zipfile

ROOT = Path(__file__).resolve().parents[1]
COOKER = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Adobe/Adobe Substance 3D Designer/sbscooker.exe"
NODE = shutil.which("node")
AVAILABLE = COOKER.is_file() and bool(NODE)
LOCK = threading.Lock()
REQUIRED = {"albedo", "normal", "roughness", "metallic", "height", "occlusion"}
ALLOWED = REQUIRED | {"opacity", "emission"}
LIMIT = 160 * 1024 * 1024


def publish(name, payload):
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,55}", name):
        raise ValueError("Invalid material name")
    with tempfile.TemporaryDirectory(prefix="crowtex-") as directory:
        folder = Path(directory)
        (folder / "maps").mkdir()
        channels = []
        dimensions = None
        # Never extract submitted paths, graphs, scripts or package references.
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            for entry in archive.infolist():
                if entry.compress_type != zipfile.ZIP_STORED or entry.file_size > LIMIT:
                    raise ValueError("Unexpected map encoding")
                key = entry.filename[5:-4]
                mask = re.fullmatch(r"layer(?:[1-9]|1[0-6])_[A-Za-z0-9]{1,30}", key)
                if ((key not in ALLOWED and not mask) or entry.filename != f"maps/{key}.png"
                        or key in channels or len(channels) >= len(ALLOWED) + 16):
                    raise ValueError("Unexpected map")
                data = archive.read(entry)
                if not data.startswith(b"\x89PNG\r\n\x1a\n") or any(
                    not 0 < int.from_bytes(data[i:i+4], "big") <= 4096 for i in (16, 20)
                ):
                    raise ValueError("Invalid image")
                size = tuple(int.from_bytes(data[i:i+4], "big") for i in (16, 20))
                if dimensions and dimensions != size:
                    raise ValueError("Mismatched map dimensions")
                dimensions = size
                (folder / "maps" / (key+".png")).write_bytes(data)
                channels.append(key)
        if not REQUIRED.issubset(channels):
            raise ValueError("Missing maps")
        options = dict(timeout=120, check=True, capture_output=True,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        script = (
            "const s=require('./src/export/substance.js');"
            "process.stdout.write(s.painterGraph(process.argv[1],process.argv.slice(4),"
            "Number(process.argv[2]),Number(process.argv[3])))"
        )
        graph = subprocess.run([NODE, "-e", script, "--", name, *map(str, dimensions), *channels],
                               cwd=ROOT, **options)
        (folder / "material.sbs").write_bytes(graph.stdout)
        subprocess.run([str(COOKER), "material.sbs", "--output-path", "."], cwd=directory, **options)
        return (folder / "material.sbsar").read_bytes()


def handle(handler):
    host = handler.headers.get("Host", "")
    port = handler.server.server_port
    if not (AVAILABLE and handler.client_address[0]=="127.0.0.1"
            and host in (f"127.0.0.1:{port}", f"localhost:{port}")
            and handler.headers.get("Origin")=="http://"+host
            and handler.headers.get("Content-Type")=="application/zip"
            and handler.path.startswith("/__painter/")):
        return handler.send_error(403)
    length = handler.headers.get("Content-Length", "")
    if not length.isdigit() or len(length)>9 or not 0<int(length)<=LIMIT:
        return handler.send_error(413)
    if not LOCK.acquire(blocking=False):
        return handler.send_error(409)
    try:
        handler.connection.settimeout(60)
        result = publish(handler.path.split("/__painter/",1)[1],handler.rfile.read(int(length)))
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError, subprocess.SubprocessError):
        return handler.send_error(422)
    finally:
        LOCK.release()
    handler.send_response(200)
    handler.send_header("Content-Type","application/octet-stream")
    handler.send_header("Content-Length",str(len(result)))
    handler.end_headers()
    handler.wfile.write(result)
