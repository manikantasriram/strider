"""Verify the exported site in both checkout states."""
from html.parser import HTMLParser
import os
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree as ET


class Links(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.hrefs = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.hrefs.extend(value for attr, value in attrs if attr == "href" and value)


out = Path(__file__).resolve().parents[1] / "site" / "out"
live = os.environ.get("NEXT_PUBLIC_DODO_SALES_LIVE") == "true"
assert not list(out.rglob("*.exe"))
assert not list(out.rglob("*.msix"))
assert not list(out.rglob("*.zip"))
pages = list(out.rglob("*.html"))
assert len(pages) >= 10
for path in pages:
    html = path.read_text(encoding="utf-8")
    assert not re.search(r"apps\.microsoft\.com/detail/|href=[\x22\x27]/downloads/|14.day trial", html, re.I), path
    links = [urlsplit(href) for href in Links(html).hrefs]
    checkouts = [url for url in links if url.hostname == "checkout.dodopayments.com"]
    if path.name not in {"404.html", "google9d715ed03759a179.html"} and path.parent.name != "_not-found":
        assert bool(checkouts) == live, path
    if not live:
        assert not checkouts, path
    for url in checkouts:
        assert url.scheme == "https" and re.fullmatch(r"/buy/pdt_[A-Za-z0-9]+", url.path), url
        query = parse_qs(url.query)
        assert query["quantity"] == ["1"]
        assert urlsplit(query["redirect_url"][0]).path == "/thanks/"
    assert all(not url.path.lower().endswith((".exe", ".msix", ".zip")) for url in links), path

home = (out / "index.html").read_text(encoding="utf-8")
assert all(f'id="{section}"' in home for section in ("demo", "features", "shortcuts", "pricing"))
assert (out / "strider-settings-preview.webp").is_file()
install = (out / "install" / "index.html").read_text(encoding="utf-8")
assert all(x in install for x in ("Photoshop", "Premiere Pro", "After Effects", "Firefox", "S mode", "Windows Terminal", 'id="compatibility"'))
support = (out / "support" / "index.html").read_text(encoding="utf-8")
assert "Control Panel" in support and 'id="uninstall"' in support and "2.0.9" in support
thanks = (out / "thanks" / "index.html").read_text(encoding="utf-8")
assert "noindex" in thanks and "once your payment completes" in thanks
urls = [urlsplit(e.text).path for e in ET.parse(out / "sitemap.xml").iterfind(".//{*}loc")]
assert {"/install/", "/privacy/"}.issubset(urls) and "/thanks/" not in urls
assert all((out / url.strip("/") / "index.html").exists() for url in urls)
print(f"PASS {len(pages)} pages, {len(urls)} sitemap entries, checkout enabled = {live}")
