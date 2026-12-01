"""SVR Prospect local worker.

Polls the API queue over an authenticated outbound connection (no inbound admin port),
runs headless browser audits with strict egress guards (SSRF protection),
and posts results back. Zero-budget: disabled commercial providers by default.
"""
from __future__ import annotations

import ipaddress
import json
import os
import re
import socket
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass, asdict

API = os.getenv("SVR_API_URL", "http://localhost:8787")
TOKEN = os.getenv("SVR_WORKER_TOKEN", "")
POLL_INTERVAL = int(os.getenv("SVR_POLL_INTERVAL", "5"))
MAX_BYTES = int(os.getenv("SVR_MAX_BYTES", str(2 * 1024 * 1024)))
TIMEOUT = int(os.getenv("SVR_TIMEOUT", "15"))

BLOCKED_HOSTNAMES = {"localhost", "metadata.google.internal", "metadata", "instance-data"}
ALLOWED_SCHEMES = {"http", "https"}
URL_RE = re.compile(r"^https?://", re.I)


class SSRFError(Exception):
    pass


def _resolve(host: str) -> list[str]:
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as e:
        raise SSRFError(f"dns failure: {e}") from e
    out: list[str] = []
    for info in infos:
        addr = info[4][0]
        if addr not in out:
            out.append(addr)
    return out


def _is_public(addr: str) -> bool:
    ip = ipaddress.ip_address(addr)
    if ip.is_private or ip.is_loopback or ip.is_link_local:
        return False
    if ip.is_reserved or ip.is_multicast or ip.is_unspecified:
        return False
    # cloud metadata endpoints
    if str(ip) in {"169.254.169.254", "100.100.100.200", "fd00:ec2::254"}:
        return False
    return True


def assert_safe_url(url: str) -> urllib.parse.ParseResult:
    if not URL_RE.match(url):
        raise SSRFError(f"scheme not allowed: {url}")
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ALLOWED_SCHEMES:
        raise SSRFError(f"scheme not allowed: {parsed.scheme}")
    host = parsed.hostname or ""
    if not host:
        raise SSRFError("missing host")
    if host.lower() in BLOCKED_HOSTNAMES:
        raise SSRFError(f"blocked hostname: {host}")
    for addr in _resolve(host):
        if not _is_public(addr):
            raise SSRFError(f"non-public address: {host} -> {addr}")
    return parsed


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        assert_safe_url(newurl)  # revalidate every hop
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def safe_fetch(url: str) -> tuple[int, dict, bytes]:
    assert_safe_url(url)
    opener = urllib.request.build_opener(_SafeRedirect())
    req = urllib.request.Request(url, headers={"User-Agent": "SVRProspect/1.0 (+audit)"})
    with opener.open(req, timeout=TIMEOUT) as r:
        body = r.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            body = body[:MAX_BYTES]
        headers = {k.lower(): v for k, v in r.headers.items()}
        return r.status, headers, body


@dataclass
class AuditJob:
    id: str
    organization_id: str
    business_id: str
    url: str


def fetch_next_job() -> dict | None:
    req = urllib.request.Request(
        f"{API}/v1/jobs/next",
        headers={"Authorization": f"Bearer {TOKEN}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read())
    except Exception:
        return None


def report(job_id: str, payload: dict) -> None:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{API}/v1/jobs/{job_id}/result",
        data=data,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=10)
    except Exception:
        pass


def run_audit(job: AuditJob) -> dict:
    try:
        status, headers, body = safe_fetch(job.url)
        return {
            "status": "ok",
            "http_status": status,
            "https": job.url.lower().startswith("https://"),
            "content_length": len(body),
            "server": headers.get("server", ""),
            "has_hsts": "strict-transport-security" in headers,
        }
    except SSRFError as e:
        return {"status": "blocked", "error": str(e)}
    except Exception as e:  # noqa: BLE001
        return {"status": "error", "error": str(e)}


def main() -> None:
    while True:
        job = fetch_next_job()
        if not job:
            time.sleep(POLL_INTERVAL)
            continue
        result = run_audit(AuditJob(**job))
        result["evidence_at"] = int(time.time())
        report(job["id"], result)
        print(json.dumps({"job": job["id"], **result}))


if __name__ == "__main__":
    main()
