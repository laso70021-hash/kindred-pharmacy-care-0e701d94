"""Authenticated ClamAV INSTREAM bridge. Deploy behind private HTTPS."""
import hmac
import json
import os
import socket
import struct
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LIMIT = 20 * 1024 * 1024
TOKEN = os.environ["BULK_IMPORT_SCAN_TOKEN"]
if not TOKEN.strip():
    raise RuntimeError("Configure BULK_IMPORT_SCAN_TOKEN before starting the scanner")


class Scanner(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/scan":
            return self.send_error(404)
        if not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + TOKEN):
            return self.send_error(401)
        try:
            remaining = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.send_error(400)
        if not 0 < remaining <= LIMIT:
            return self.send_error(413)
        self.connection.settimeout(90)
        try:
            with socket.create_connection((os.getenv("CLAMAV_HOST", "clamav"), 3310), 10) as av:
                av.settimeout(75)
                av.sendall(b"zINSTREAM\0")
                while remaining:
                    chunk = self.rfile.read(min(65536, remaining))
                    if not chunk:
                        return self.send_error(400)
                    av.sendall(struct.pack("!I", len(chunk)) + chunk)
                    remaining -= len(chunk)
                av.sendall(struct.pack("!I", 0))
                result = av.makefile("rb").read(4096).rstrip(b"\0\n")
        except OSError:
            return self.send_error(503)
        if result != b"stream: OK" and not result.endswith(b" FOUND"):
            return self.send_error(503)
        payload = json.dumps({"clean": result == b"stream: OK"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


ThreadingHTTPServer(("0.0.0.0", 8089), Scanner).serve_forever()
