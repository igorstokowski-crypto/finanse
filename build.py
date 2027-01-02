#!/usr/bin/env python3
"""Składa gotową stronę w docs/ z kodu w src/ i web/ oraz bibliotek w vendor/."""
import hashlib, json, re, shutil
from pathlib import Path
R = Path(__file__).parent; D = R / 'docs'
if D.exists(): shutil.rmtree(D)
shutil.copytree(R / 'vendor', D / 'vendor')
for f in (R / 'src').iterdir(): shutil.copy(f, D)
for f in (R / 'web').iterdir(): shutil.copy(f, D)
CSP = (
    "default-src 'self'; "
    "script-src 'self' 'wasm-unsafe-eval' https://apis.google.com; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; "
    "font-src 'self'; "
    "worker-src 'self' blob:; "
    "connect-src 'self' data: blob: https://*.googleapis.com https://securetoken.google.com https://apis.google.com https://api.nbp.pl https://api.frankfurter.dev http://127.0.0.1:* ws://127.0.0.1:*; "
    "frame-src https://*.firebaseapp.com https://accounts.google.com; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "form-action 'self'"
)
h = (D / 'index.html').read_text(encoding='utf-8')
h = re.sub(r'<meta name="claude:search".*?>\n', '', h, flags=re.S)
h = re.sub(r'<link rel="stylesheet" href="https://fonts.*?>\n', '', h)
h = h.replace(
    '<link rel="stylesheet" href="style.css">',
    f'<meta http-equiv="Content-Security-Policy" content="{CSP}">\n'
    '<meta name="theme-color" content="#f2f5f9" media="(prefers-color-scheme: light)">\n'
    '<meta name="theme-color" content="#0b0e15" media="(prefers-color-scheme: dark)">\n'
    '<meta name="robots" content="noindex">\n'
    '<link rel="manifest" href="manifest.webmanifest">\n'
    '<link rel="icon" href="icon-192.png">\n'
    '<link rel="apple-touch-icon" href="icon-192.png">\n'
    '<link rel="stylesheet" href="style.css">\n'
    '<link rel="stylesheet" href="extra.css">'
)
h = h.replace('<script src="firm.js">', '<script src="config.js"></script>\n<script src="lock.js"></script>\n<script src="cloud.js"></script>\n<script src="firm.js">')
(D / 'index.html').write_text(h, encoding='utf-8', newline='\n')
big = ('vendor/core', 'vendor/tesseract', 'vendor/worker', 'vendor/pol', 'vendor/pdf')
fs = sorted(p.relative_to(D).as_posix() for p in D.rglob('*') if p.is_file())
core = ['./'] + [f for f in fs if f not in ('sw.js', 'index.html') and not f.startswith(big)]
# bez \r\n, zeby Windows i Linux (GitHub Actions) liczyly ten sam numer wersji
v = hashlib.sha256(b''.join((D / f).read_bytes().replace(b'\r\n', b'\n') for f in fs)).hexdigest()[:10]
s = D / 'sw.js'; s.write_text(s.read_text(encoding='utf-8').replace('__V__', v).replace('__CORE__', json.dumps(core)), encoding='utf-8', newline='\n')
(D / '.nojekyll').write_text('', encoding='utf-8', newline='\n')
print(v, len(fs), 'plików')
