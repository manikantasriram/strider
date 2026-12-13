"""Validate the static export in prelaunch and published modes."""
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

out = Path(__file__).resolve().parents[1] / "site" / "out"
product = os.getenv("NEXT_PUBLIC_MICROSOFT_STORE_ID", "").strip().upper()
live = os.getenv("NEXT_PUBLIC_STORE_LIVE") == "true" and re.fullmatch("[A-Z0-9]{12}", product)
target = "https://apps.microsoft.com/detail/" + product
assert not list(out.rglob("*.exe")), "Installers must not be public"
pages = list(out.rglob("*.html"))
assert len(pages) >= 10
for path in pages:
    html = path.read_text(encoding="utf-8")
    assert not re.search(r"dodopayments|/downloads/|14.day trial", html, re.I), path
    if not live:
        assert "apps.microsoft.com/detail/" not in html, path
    for url in re.findall('href="(https://apps.microsoft.com/[^"]*)"', html):
        assert live and url == target, (path, url)
for slug in ["", "install", "support", "terms", "privacy", "guide", "release-notes"]:
    html = (out / slug / "index.html").read_text(encoding="utf-8")
    if slug in ("", "install"):
        assert all(x in html for x in ("Photoshop", "Premiere Pro", "After Effects")), slug
        assert (f'href="{target}"' in html) == bool(live), slug
        assert 'id="compatibility"' in html
        assert all(x in html for x in ("Firefox", "S mode", "picture-in-picture", "Windows Terminal")), slug
    if slug == "install":
        assert all(x in html for x in ("Notepad", "Paint", "Chrome", "Microsoft Edge", "PowerShell ISE", "Visual Studio Code", "Windows Server 2025"))
    if slug == "support":
        assert '<details class="older-installer">' in html
        assert "If either file is missing, stop" in html
        assert "permissions error with the 2.0.9 installer?" in html
        assert 'id="uninstall"' in html and "right-click" in html
    if slug == "":
        assert ("Download for Windows" in html) == bool(live)
        if live:
            assert html.count(f'href="{target}"') >= 4
urls = [urlsplit(e.text).path for e in ET.parse(out / "sitemap.xml").iterfind(".//{*}loc")]
assert "/install/" in urls and "/privacy/" in urls
assert all((out / url.strip("/") / "index.html").exists() for url in urls)
print("PASS", len(pages), "pages,", len(urls), "sitemap entries, Store live =", bool(live))
