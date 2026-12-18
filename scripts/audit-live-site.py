"""Read-only deployment checks against a freshly built dist/site. No document data is sent."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlsplit

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="https://business-document-studio.pages.dev")
parser.add_argument("--root", default="dist/site")
parser.add_argument("--output", default="artifacts/release/live-audit.json")
parser.add_argument("--workers", type=int, default=6)
args = parser.parse_args()
base = args.base.rstrip("/")
assert urlsplit(base).scheme == "https" and urlsplit(base).path == "", "Use an HTTPS origin"
root = Path(args.root)
assert (root / "index.html").is_file(), "Build the site first"
entries = []
for file in sorted(root.rglob("*")):
    ext = file.suffix.lower()
    if ext not in {".html", ".pdf", ".docx", ".xlsx"} or file.name == "404.html":
        continue
    path = "/" + file.relative_to(root).as_posix()
    if path.endswith("/index.html"):
        path = path[:-10]
    entries.append((path, file, 200))
entries += [(path, None, 404) for path in ("/this-route-must-not-exist-bds-audit/", "/workspace/this-route-must-not-exist-bds-audit/")]

def check(entry):
    path, file, status = entry
    result = {"path": path, "expectedStatus": status}
    try:
        with tempfile.TemporaryDirectory() as temp:
            body, header = Path(temp)/"body", Path(temp)/"header"
            proc = subprocess.run(["curl", "--disable", "--silent", "--show-error",
                "--location", "--max-redirs", "3", "--proto", "=https", "--proto-redir", "=https",
                "--connect-timeout", "10", "--max-time", "25", "--retry", "1", "--retry-delay", "1",
                "--dump-header", str(header), "--output", str(body),
                "--write-out", "%{http_code} %{url_effective}", base + path],
                capture_output=True, text=True, timeout=60)
            if proc.returncode:
                raise RuntimeError(proc.stderr.strip() or "curl failed")
            code, effective = proc.stdout.split(" ", 1)
            h = header.read_text(errors="replace").strip().replace("\r\n", "\n").split("\n\n")[-1].lower()
            b = body.read_bytes()
            result.update(status=int(code), sameOrigin=urlsplit(effective).netloc == urlsplit(base).netloc,
                          noindex=any(line.startswith("x-robots-tag:") and "noindex" in line for line in h.splitlines()))
            if file and file.suffix == ".html":
                # HTML may be rewritten by a hosting service; compare content and privacy separately.
                result.update(html=b"<h1" in b.lower(), csp="connect-src 'none'" in h and "form-action 'none'" in h,
                              metaNoindex=b'name="robots" content="noindex,nofollow"' in b.lower())
                result["ok"] = all(result[k] for k in ("sameOrigin","noindex","html","csp","metaNoindex")) and int(code)==status
            elif file:
                result["identical"] = hashlib.sha256(b).digest() == hashlib.sha256(file.read_bytes()).digest()
                result["ok"] = all(result[k] for k in ("sameOrigin","noindex","identical")) and int(code)==status
            else:
                result["ok"] = result["sameOrigin"] and result["noindex"] and int(code)==status
    except Exception as error:
        result.update(ok=False,error=str(error))
    return result

reports = []
with concurrent.futures.ThreadPoolExecutor(max_workers=min(max(args.workers, 1), 10)) as pool:
    futures = [pool.submit(check, item) for item in entries]
    for future in concurrent.futures.as_completed(futures):
        result = future.result()
        reports.append(result)
        if not result["ok"]:
            print("FAIL", result, flush=True)
        if len(reports) % 25 == 0:
            print(f"{len(reports)}/{len(entries)} checked", flush=True)
out = Path(args.output)
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(sorted(reports, key=lambda r:r["path"]), indent=2))
print(f"{sum(r['ok'] for r in reports)}/{len(entries)} passed; {out}", flush=True)
raise SystemExit(0 if all(r["ok"] for r in reports) else 1)
