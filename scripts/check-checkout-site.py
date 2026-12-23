"""Verify the exported site in both checkout states."""
from html.parser import HTMLParser
import os
import json
import hashlib
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit, urljoin
from xml.etree import ElementTree as ET


class Links(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.hrefs = []
        self.ids = set()
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.ids.update(value for attr, value in attrs if attr == "id" and value)
        self.hrefs.extend(value for attr, value in attrs if attr == "href" and value)


out = Path(__file__).resolve().parents[1] / "site" / "out"
live = False  # Checkout is permanently disabled for the free edition.
download = "/windows/Strider_1.0.0_x64-setup.exe"
binary = out / download.lstrip("/")
# verify-release.mjs authenticates the payloads. Only explicitly declared builds may ship.
expected = {binary}
for channel in ("stable", "beta"):
    manifest = json.loads((out / "updates" / f"{channel}.json").read_text())
    if "build" in manifest:
        expected.add(out / "updates" / channel / f'{manifest["build"]}.exe')
assert set(out.rglob("*.exe")) == expected, "Missing or unexpected executable"
assert binary.read_bytes()[:2] == b"MZ"
sha = hashlib.sha256(binary.read_bytes()).hexdigest()
assert (binary.parent / "SHA256SUMS.txt").read_text().lower().split() == [sha, binary.name.lower()]
assert not list(out.rglob("*.msix"))
assert not list(out.rglob("*.zip"))
pages = list(out.rglob("*.html"))
assert len(pages) >= 10
parsed = {p: Links(p.read_text(encoding="utf-8")) for p in pages}
for path in pages:
    html = path.read_text(encoding="utf-8")
    assert not re.search(r"apps\.microsoft\.com/detail/|href=[\x22\x27]/downloads/|14.day trial", html, re.I), path
    assert not re.search(r"\bStrider[ _-]+(?:v)?2[.]|\b2[.]0[.]9\b", html, re.I), path
    links = [urlsplit(href) for href in parsed[path].hrefs]
    for link in links:
        if link.scheme or link.netloc:
            continue
        target = out / urljoin("/" + path.relative_to(out).as_posix(), link.path).lstrip("/")
        if target.is_dir():
            target /= "index.html"
        assert target.is_file(), (path, link)
        if link.fragment and target in parsed:
            assert link.fragment in parsed[target].ids, (path, link)
    checkouts = [url for url in links if url.hostname == "checkout.dodopayments.com"]
    if path.name not in {"404.html", "google9d715ed03759a179.html"} and path.parent.name != "_not-found":
        assert not checkouts, path
    if not live:
        assert not checkouts, path
    for url in checkouts:
        assert url.scheme == "https" and re.fullmatch(r"/buy/pdt_[A-Za-z0-9]+", url.path), url
        query = parse_qs(url.query)
        assert query["quantity"] == ["1"]
        assert urlsplit(query["redirect_url"][0]).path == "/thanks/"
    assert all(url.geturl() == download or not url.path.lower().endswith((".exe", ".msix", ".zip")) for url in links), path
    if path in [out / "index.html", out / "install/index.html"]:
        assert "/install/" in Links(html).hrefs and "Free release status" in html
        assert "free" in html.lower() or "open source" in html.lower() or "open-source" in html.lower()

home = (out / "index.html").read_text(encoding="utf-8")
assert all(f'id="{section}"' in home for section in ("demo", "keys", "layouts", "features", "shortcuts", "pricing"))
assert parsed[out / "index.html"].hrefs.count(download) == 0
assert all(label in home for label in ("Open another", "Interactive shortcut preview", "Switch demo window", "Workspace preview layout"))
assert (out / "strider-settings-preview.webp").is_file()
install = (out / "install" / "index.html").read_text(encoding="utf-8")
assert sha in install
assert all(x in install for x in ("Photoshop", "Premiere Pro", "After Effects", "Firefox", "S mode", "Windows Terminal", 'id="compatibility"'))
support = (out / "support" / "index.html").read_text(encoding="utf-8")
assert "Control Panel" in support and 'id="uninstall"' in support and "Earlier purchases" in support
notes = (out / "release-notes" / "index.html").read_text(encoding="utf-8")
assert "1.0.0" in notes and "Build 2" in notes and "/install/" in parsed[out / "release-notes" / "index.html"].hrefs
thanks = (out / "thanks" / "index.html").read_text(encoding="utf-8")
assert "noindex" in thanks and "Support for previous Strider orders" in thanks
urls = [urlsplit(e.text).path for e in ET.parse(out / "sitemap.xml").iterfind(".//{*}loc")]
assert {"/install/", "/privacy/", "/engineering/", "/release-notes/"}.issubset(urls) and "/thanks/" not in urls
assert all((out / url.strip("/") / "index.html").exists() for url in urls)
print(f"PASS {len(pages)} pages, {len(urls)} sitemap entries, checkout enabled = {live}")

for path in urls:
    html = (out / path.strip("/") / "index.html").read_text(encoding="utf-8")
    assert 'rel="canonical"' in html and 'name="description"' in html, path
    assert 'content="noindex' not in html, path
    assert not re.search(r'trial (?:starts|begins|lasts)[^.<]{0,50}first (?:open|launch)|every 14 days', html, re.I), path
assert '"SoftwareApplication"' in home and '"FAQPage"' in home
print("PASS sitemap metadata, indexing and product schema")
