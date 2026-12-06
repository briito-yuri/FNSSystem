#!/usr/bin/env python3
"""Servidor local de desenvolvimento do Front-End FNS Repasses.

Serve os arquivos estáticos de `frontend/` em 127.0.0.1:5173 (padrão) e realiza
proxy reverso transparente de `/api/*` para o back-end Java local (127.0.0.1:8765),
suportando GET, POST, OPTIONS e streaming de CSV com Content-Disposition.

Usa apenas a biblioteca padrão do Python 3 (sem dependências externas).
"""

from __future__ import annotations

import argparse
import base64
import glob
import http.server
import json
import mimetypes
import os
import posixpath
import re
import shutil
import socketserver
import subprocess
import sys
import tempfile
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


def _find_chromium_binary() -> str | None:
    """Localiza Chromium/Chrome/Brave/Edge local para gerar PDF vetorial A4 direto."""
    env_bin = os.environ.get("FNS_PDF_BROWSER")
    if env_bin and os.path.isfile(env_bin) and os.access(env_bin, os.X_OK):
        return env_bin

    candidates: list[str] = []
    home = Path.home()
    # Playwright Chromium cache (macOS & Linux)
    candidates.extend(sorted(glob.glob(str(home / "Library/Caches/ms-playwright/chromium-*/chrome-mac/Chromium.app/Contents/MacOS/Chromium")), reverse=True))
    candidates.extend(sorted(glob.glob(str(home / "Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing")), reverse=True))
    candidates.extend(sorted(glob.glob(str(home / ".cache/ms-playwright/chromium-*/chrome-linux/chrome")), reverse=True))
    # Navegadores padrão macOS
    candidates.extend([
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ])
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
        found = shutil.which(name)
        if found:
            candidates.append(found)

    for path in candidates:
        if path and os.path.isfile(path) and os.access(path, os.X_OK):
            return path
    return None


def _sanitize_pdf_filename(name: str | None) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", str(name or "fns-relatorio.pdf")).strip("-.")
    if not base:
        base = "fns-relatorio.pdf"
    if not base.lower().endswith(".pdf"):
        base += ".pdf"
    return base


def _inline_local_css() -> str:
    """Lê tokens.css, base.css e print.css localmente removendo @import externos para PDF 100% offline."""
    chunks: list[str] = []
    for name in ("tokens.css", "base.css", "print.css"):
        css_path = FRONTEND_DIR / "css" / name
        if css_path.is_file():
            txt = css_path.read_text(encoding="utf-8")
            txt = re.sub(r"@import\s+url\([^)]*https?://[^)]*\)\s*;", "", txt, flags=re.IGNORECASE)
            chunks.append(txt)
    return "\n".join(chunks)


def _inline_local_logo_srcs(html: str) -> str:
    """Substitui src='assets/logo/*.svg|png' por data URI inline para renderização 100% offline."""
    def repl(match: re.Match[str]) -> str:
        quote = match.group(1)
        rel = match.group(2)
        asset = (FRONTEND_DIR / rel).resolve()
        try:
            asset.relative_to(FRONTEND_DIR.resolve())
        except ValueError:
            return match.group(0)
        if not asset.is_file():
            return match.group(0)
        ext = asset.suffix.lower()
        mime = "image/svg+xml" if ext == ".svg" else "image/png"
        b64 = base64.b64encode(asset.read_bytes()).decode("ascii")
        return f'src={quote}data:{mime};base64,{b64}{quote}'

    return re.sub(r'src=(["\'])(assets/logo/[^"\']+\.(?:svg|png))\1', repl, html)


def _build_standalone_pdf_html(fragment_html: str, single_page: bool) -> str:
    inlined_css = _inline_local_css()
    inlined_html = _inline_local_logo_srcs(fragment_html)

    page_css = (
        """
        @page { size: A4 portrait; margin: 0; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: 210mm;
          height: 297mm;
          overflow: hidden !important;
          background: #ffffff !important;
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }
        .pdf-sheet {
          width: 210mm !important;
          min-height: 297mm !important;
          max-width: none !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          overflow: hidden !important;
          box-sizing: border-box !important;
          page-break-after: auto !important;
          break-after: auto !important;
        }
        """
        if single_page
        else """
        @page { size: A4 portrait; margin: 8mm 8mm; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }
        .pdf-sheet {
          width: 100% !important;
          min-height: auto !important;
          max-width: none !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          box-shadow: none !important;
          overflow: visible !important;
          box-sizing: border-box !important;
          page-break-after: auto !important;
          break-after: auto !important;
        }
        thead { display: table-header-group; }
        tr, .pdf-block, .pdf-section, .pdf-kpi-row, .pdf-summary-box {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        """
    )

    fit_script = (
        """
        <script>
          (() => {
            const sheet = document.querySelector('.pdf-sheet');
            if (!sheet) return;
            // A4 em 96dpi = 793.7px x 1122.5px — ajusta proporcionalmente para caber 100% em 1 folha cheia
            const targetH = 1122;
            const actualH = sheet.scrollHeight;
            if (actualH > targetH) {
              const scale = Math.max(0.62, targetH / actualH);
              sheet.style.zoom = String(scale);
              sheet.style.minHeight = Math.floor(targetH / scale) + 'px';
            }
          })();
        </script>
        """
        if single_page
        else ""
    )

    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    {inlined_css}
    {page_css}
  </style>
</head>
<body>
  {inlined_html}
  {fit_script}
</body>
</html>
"""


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
        path = urllib.parse.urlsplit(self.path).path
        if path == "/local/gerar-pdf":
            self._handle_generate_pdf()
        elif self._is_api_route():
            self._proxy_to_backend("POST")
        else:
            self._send_json_error(405, "Método POST disponível apenas nas rotas /api/* e /local/gerar-pdf.")

    def do_OPTIONS(self) -> None:
        if self._is_api_route():
            self._proxy_to_backend("OPTIONS")
        else:
            self.send_response(204)
            self.send_header("Allow", "GET, HEAD, POST, OPTIONS")
            self.send_header("Content-Length", "0")
            self.end_headers()

    def _handle_generate_pdf(self) -> None:
        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            self._send_json_error(400, "Content-Length inválido.")
            return
        if length <= 0 or length > 20 * 1024 * 1024:
            self._send_json_error(400, "Payload do relatório inválido ou muito grande.")
            return

        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json_error(400, "JSON inválido em /local/gerar-pdf.")
            return

        html_fragment = data.get("html")
        if not isinstance(html_fragment, str) or not html_fragment.strip():
            self._send_json_error(400, "Campo 'html' obrigatório.")
            return

        filename = _sanitize_pdf_filename(data.get("filename"))
        single_page = bool(data.get("singlePage", True))

        browser_bin = _find_chromium_binary()
        if not browser_bin:
            self._send_json_error(
                501,
                "Nenhum navegador Chromium/Chrome local encontrado para gerar PDF direto.",
            )
            return

        full_html = _build_standalone_pdf_html(html_fragment, single_page)

        try:
            with tempfile.TemporaryDirectory(prefix="fns-pdf-") as tmpdir:
                html_path = Path(tmpdir) / "relatorio.html"
                pdf_path = Path(tmpdir) / "relatorio.pdf"
                html_path.write_text(full_html, encoding="utf-8")

                cmd = [
                    browser_bin,
                    "--headless=new",
                    "--disable-gpu",
                    "--no-pdf-header-footer",
                    f"--print-to-pdf={pdf_path}",
                    html_path.as_uri(),
                ]
                proc = subprocess.run(
                    cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    timeout=45,
                    check=False,
                )
                if proc.returncode != 0 or not pdf_path.is_file():
                    err_txt = (proc.stderr or b"").decode("utf-8", errors="ignore")[-400:]
                    self._send_json_error(500, f"Falha ao renderizar PDF A4: {err_txt or 'erro interno'}")
                    return

                pdf_bytes = pdf_path.read_bytes()
        except subprocess.TimeoutExpired:
            self._send_json_error(504, "Tempo excedido ao gerar o arquivo PDF.")
            return
        except Exception as exc:
            self._send_json_error(500, f"Erro ao gerar PDF: {exc}")
            return

        self.send_response(200)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(pdf_bytes)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(pdf_bytes)
            self.wfile.flush()
        except BrokenPipeError:
            pass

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
