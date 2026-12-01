"""Loopback-only preview server. It serves only the chest preview and Three.js."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[3]
PREVIEW = Path(__file__).resolve().with_name("preview")
MODELS = ROOT / "public/royale/chest-preview/models"

parser = argparse.ArgumentParser()
parser.add_argument("--port", type=int, default=3279)
parser.add_argument("--three", type=Path, default=ROOT / "node_modules/three")
args = parser.parse_args()
THREE = args.three.resolve()
if not (THREE / "build/three.module.js").is_file():
    parser.error("Provide the installed Three.js package directory with --three.")


class PreviewHandler(SimpleHTTPRequestHandler):
    def translate_path(self, request_path):
        prefix = "/royale/chest-preview/"
        url = unquote(urlsplit(request_path).path)
        if url == "/":
            return str(PREVIEW / "index.html")
        if not url.startswith(prefix):
            return str(PREVIEW / ".not-found")
        relative = url[len(prefix):]
        if relative.startswith("vendor/"):
            _, _, filename = relative.partition("/")
            folder = THREE
        elif relative.startswith("models/"):
            folder, filename = MODELS, relative.removeprefix("models/")
        else:
            folder, filename = PREVIEW, relative or "index.html"
        target = (folder / filename).resolve()
        return str(target if target.is_relative_to(folder) and target.is_file() else PREVIEW / ".not-found")

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


with ThreadingHTTPServer(("127.0.0.1", args.port), PreviewHandler) as server:
    print(f"http://127.0.0.1:{args.port}/royale/chest-preview/", flush=True)
    server.serve_forever()
