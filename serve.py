"""Static server for the game with caching off (python serve.py [port])."""
import functools
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".glb": "model/gltf-binary"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(os.environ.get("PORT") or (sys.argv[1] if len(sys.argv) > 1 else 8361))   # (the preview tool may hand out another port)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "game")
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(NoCache, directory=root)).serve_forever()
