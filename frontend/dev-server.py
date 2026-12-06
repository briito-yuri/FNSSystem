#!/usr/bin/env python3
"""Servidor local de desenvolvimento do Front-End FNS Repasses.

Serve os arquivos estáticos de `frontend/` em 127.0.0.1:5173 (padrão) e realiza
proxy reverso transparente de `/api/*` para o back-end Java local (127.0.0.1:8765),
suportando GET, POST, OPTIONS e streaming de CSV com Content-Disposition.

Usa apenas a biblioteca padrão do Python 3 (sem dependências externas).
"""

from __future__ import annotations

import argparse
import http.server
import json
import mimetypes
import os
import posixpath
import socketserver
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

FRONTEND_DIR = Path(__file__).resolve().parent
CHUNK_SIZE = 64 * 1024

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".csv": "text/csv; charset=utf-8",
}

PROXY_RESPONSE_HEADERS = (
    "Content-Type",
    "Content-Disposition",
    "Content-Length",
    "Location",
    "Allow",
    "Cache-Control",
    "Vary",
)


class FnsDevRequestHandler(http.server.BaseHTTPRequestHandler):
    api_base_url: str = "http://127.0.0.1:8765"
    static_root: Path = FRONTEND_DIR
    protocol_version = "HTTP/1.1"

    def do_GET(self) -> None:
        if self._is_api_route():
            self._proxy_to_backend("GET")
        else:
            self._serve_static(head_only=False)

    def do_HEAD(self) -> None:
        if self._is_api_route():
            self._proxy_to_backend("HEAD")
        else:
            self._serve_static(head_only=True)

    def do_POST(self) -> None:
        if self._is_api_route():
            self._proxy_to_backend("POST")
        else:
            self._send_json_error(405, "Método POST disponível apenas nas rotas /api/*.")

    def do_OPTIONS(self) -> None:
        if self._is_api_route():
            self._proxy_to_backend("OPTIONS")
        else:
            self.send_response(204)
            self.send_header("Allow", "GET, HEAD, OPTIONS")
            self.send_header("Content-Length", "0")
            self.end_headers()

    def _is_api_route(self) -> bool:
        path = urllib.parse.urlsplit(self.path).path
        return path == "/api" or path.startswith("/api/")

    def _proxy_to_backend(self, method: str) -> None:
        parsed_api = urllib.parse.urlsplit(self.api_base_url)
        target_url = f"{self.api_base_url.rstrip('/')}{self.path}"

        body = None
        content_length = self.headers.get("Content-Length")
        if content_length is not None:
            try:
                length = int(content_length)
            except ValueError:
                self._send_json_error(400, "Cabeçalho Content-Length inválido.")
                return
            if length > 0:
                body = self.rfile.read(length)

        forward_headers = {
            "Host": parsed_api.netloc,
            "Accept": self.headers.get("Accept", "*/*"),
        }
        if self.headers.get("Content-Type"):
            forward_headers["Content-Type"] = self.headers["Content-Type"]

        request = urllib.request.Request(
            target_url,
            data=body,
            headers=forward_headers,
            method=method,
        )

        try:
            with urllib.request.urlopen(request, timeout=120) as upstream:
                self._relay_upstream_response(upstream, head_only=(method == "HEAD"))
        except urllib.error.HTTPError as http_err:
            self._relay_upstream_response(http_err, head_only=(method == "HEAD"))
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            self._send_json_error(
                502,
                f"Back-end local indisponível em {self.api_base_url}. "
                "Inicie o servidor com ./iniciar-backend.command.",
            )

    def _relay_upstream_response(self, upstream, head_only: bool = False) -> None:
        status = getattr(upstream, "status", getattr(upstream, "code", 200))
        headers = upstream.headers

        has_content_length = headers.get("Content-Length") is not None
        transfer_encoding = (headers.get("Transfer-Encoding") or "").lower()

        # Quando a resposta vem sem Content-Length (ex.: streaming CSV chunked do Java),
        # fechamos a conexão ao terminar o streaming para HTTP/1.1 não aguardar EOF indefinidamente.
        use_close = not has_content_length or "chunked" in transfer_encoding

        self.send_response(status)
        for header_name in PROXY_RESPONSE_HEADERS:
            value = headers.get(header_name)
            if value is not None:
                if header_name == "Content-Length" and use_close:
                    continue
                self.send_header(header_name, value)

        if status == 204 and not has_content_length:
            self.send_header("Content-Length", "0")
        elif use_close:
            self.send_header("Connection", "close")
            self.close_connection = True

        self.end_headers()

        if head_only or status == 204:
            return

        while True:
            chunk = upstream.read(CHUNK_SIZE)
            if not chunk:
                break
            try:
                self.wfile.write(chunk)
                self.wfile.flush()
            except BrokenPipeError:
                break

    def _serve_static(self, head_only: bool = False) -> None:
        raw_path = urllib.parse.urlsplit(self.path).path
        decoded = urllib.parse.unquote(raw_path)
        normalized = posixpath.normpath(decoded)

        if normalized in ("/", "."):
            rel_path = "index.html"
        else:
            rel_path = normalized.lstrip("/")

        candidate = (self.static_root / rel_path).resolve()
        root_resolved = self.static_root.resolve()

        # Bloqueio contra path traversal
        try:
            candidate.relative_to(root_resolved)
        except ValueError:
            self._send_json_error(403, "Caminho fora do diretório permitido.")
            return

        if candidate.is_dir():
            candidate = candidate / "index.html"

        if not candidate.is_file():
            self._send_json_error(404, f"Arquivo não encontrado: {raw_path}")
            return

        ext = candidate.suffix.lower()
        content_type = MIME_OVERRIDES.get(ext)
        if not content_type:
            guessed, _ = mimetypes.guess_type(str(candidate))
            content_type = guessed or "application/octet-stream"

        stat = candidate.stat()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(stat.st_size))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()

        if head_only:
            return

        with candidate.open("rb") as fp:
            while True:
                chunk = fp.read(CHUNK_SIZE)
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except BrokenPipeError:
                    break

    def _send_json_error(self, status: int, message: str) -> None:
        payload = json.dumps({"erro": message}, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, format: str, *args) -> None:
        sys.stderr.write(f"[frontend] {self.address_string()} - {format % args}\n")


class ReusableThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Servidor local do Front-End FNS Repasses com proxy reverso para /api/*."
    )
    parser.add_argument(
        "--host",
        default=os.environ.get("FNS_FRONT_HOST", "127.0.0.1"),
        help="Endereço de bind local (padrão: 127.0.0.1)",
    )
    parser.add_argument(
        "--porta",
        "-p",
        type=int,
        default=int(os.environ.get("FNS_FRONT_PORTA", "5173")),
        help="Porta local do front-end (padrão: 5173)",
    )
    parser.add_argument(
        "--api-url",
        default=os.environ.get("FNS_API_URL", "http://127.0.0.1:8765"),
        help="URL base da API back-end para o proxy /api/* (padrão: http://127.0.0.1:8765)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])

    class ConfiguredHandler(FnsDevRequestHandler):
        api_base_url = args.api_url.rstrip("/")
        static_root = FRONTEND_DIR

    try:
        server = ReusableThreadingHTTPServer((args.host, args.porta), ConfiguredHandler)
    except OSError as exc:
        sys.stderr.write(f"Erro ao iniciar servidor em {args.host}:{args.porta}: {exc}\n")
        return 1

    print("=" * 60)
    print(" FNS Repasses · Front-End Local (HTML/CSS/JS + Proxy API)")
    print("=" * 60)
    print(f" Front-End:  http://{args.host}:{args.porta}")
    print(f" Diretório:  {FRONTEND_DIR}")
    print(f" Proxy /api: {args.api_url.rstrip('/')}")
    print("-" * 60)
    print(" Pressione Ctrl+C para encerrar.")
    print("=" * 60, flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
