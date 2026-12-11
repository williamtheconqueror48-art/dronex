#!/usr/bin/env python3
"""CONNECT-tunnelling forward proxy for headless-Chromium screenshots.

Listens on 127.0.0.1:8888. Chrome is launched with
    --proxy-server=http://127.0.0.1:8888
and every request is forwarded to the sandbox egress proxy named by
$https_proxy, with Proxy-Authorization injected from that URL's userinfo.

- HTTPS targets: CONNECT host:port is forwarded upstream as-is, then bytes
  are relayed both ways (TLS interception happens at the egress proxy).
- Plain HTTP targets: absolute-URI request forwarded upstream as-is.

Credentials are read from the environment only and are never logged.
"""
from __future__ import annotations

import base64
import os
import select
import socket
import threading
import urllib.parse

LISTEN_HOST = "127.0.0.1"
LISTEN_PORT = 8888
BUF = 65536


def upstream() -> tuple[str, int, str | None]:
    raw = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY") or ""
    u = urllib.parse.urlparse(raw)
    auth = None
    if u.username:
        auth = base64.b64encode(
            f"{urllib.parse.unquote(u.username)}:{urllib.parse.unquote(u.password or '')}".encode()
        ).decode()
    return u.hostname or "127.0.0.1", u.port or 8080, auth


def relay(a: socket.socket, b: socket.socket) -> None:
    """Bidirectional byte relay until either side closes."""
    socks = [a, b]
    try:
        while True:
            r, _, _ = select.select(socks, [], [], 60)
            if not r:
                break
            for s in r:
                try:
                    data = s.recv(BUF)
                except OSError:
                    return
                if not data:
                    return
                (b if s is a else a).sendall(data)
    except OSError:
        pass
    finally:
        for s in socks:
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            s.close()


def handle_client(client: socket.socket) -> None:
    host, port, auth = upstream()
    try:
        req = b""
        while b"\r\n\r\n" not in req and len(req) < 65536:
            chunk = client.recv(4096)
            if not chunk:
                return
            req += chunk
        head, _, _ = req.partition(b"\r\n\r\n")
        first = head.split(b"\r\n", 1)[0].decode("latin-1")
        parts = first.split(" ")
        if len(parts) < 2:
            return
        method, target = parts[0].upper(), parts[1]

        up = socket.create_connection((host, port), timeout=30)
        try:
            if method == "CONNECT":
                up.sendall(
                    ("CONNECT " + target + " HTTP/1.1\r\n"
                     "Host: " + target + "\r\n"
                     + ("Proxy-Authorization: Basic " + auth + "\r\n" if auth else "")
                     + "\r\n").encode("latin-1")
                )
                resp = b""
                while b"\r\n\r\n" not in resp:
                    chunk = up.recv(4096)
                    if not chunk:
                        client.sendall(b"HTTP/1.1 502 Bad Gateway\r\n\r\n")
                        return
                    resp += chunk
                if b" 200 " not in resp.split(b"\r\n", 1)[0]:
                    client.sendall(b"HTTP/1.1 502 Bad Gateway\r\n\r\n")
                    return
                client.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                relay(client, up)
            else:
                # Plain HTTP: forward the absolute-URI request upstream.
                headers = head.split(b"\r\n")[1:]
                out = [first.encode("latin-1")]
                for h in headers:
                    if h.lower().startswith(b"proxy-authorization:"):
                        continue
                    out.append(h)
                if auth:
                    out.append(f"Proxy-Authorization: Basic {auth}".encode("latin-1"))
                up.sendall(b"\r\n".join(out) + b"\r\n\r\n" + req.split(b"\r\n\r\n", 1)[1])
                relay(up, client)
        finally:
            try:
                up.close()
            except OSError:
                pass
    except OSError:
        return
    finally:
        try:
            client.close()
        except OSError:
            pass


def main() -> None:
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind((LISTEN_HOST, LISTEN_PORT))
    srv.listen(50)
    print(f"fwdproxy listening on {LISTEN_HOST}:{LISTEN_PORT}", flush=True)
    while True:
        client, _ = srv.accept()
        threading.Thread(target=handle_client, args=(client,), daemon=True).start()


if __name__ == "__main__":
    main()
