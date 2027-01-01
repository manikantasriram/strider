# Releasing

Everything happens on the developer’s PC. You need Inno Setup 6, and the update-signing key `StriderUpdates1` in your Windows account. Never export or print that key, and never change `config/update-key.txt`: installed copies would stop trusting updates.

## Build and test

1. Set the version in `Cargo.toml`, `app/package.json`, `app/src/mock.ts`, `app/src-tauri/tauri.conf.json` and `site/app/site.ts`. Raise the number in `config/update-build.txt`. A build number is used once.
2. Update `CHANGELOG.md` and the website’s release notes.
3. Run every check in [TESTING.md](TESTING.md).
4. Build the program and the installer:

```powershell
cd app
npm ci
npx tauri build --no-bundle
cd ..
& "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe" packaging\windows\Strider.iss
```

The installer is in `target\installer`. Don’t rebuild it after this, because everything below names these exact bytes.

## Publish

1. Sign it for both channels, in Windows PowerShell:

```powershell
powershell -File scripts\create-update.ps1 -Installer target\installer\Strider_<version>_x64-setup.exe -Channel stable
powershell -File scripts\create-update.ps1 -Installer target\installer\Strider_<version>_x64-setup.exe -Channel beta
```

2. Copy `target\update-feed\updates` over `site\public\updates` and remove the older numbered installers.
3. Put the installer’s SHA-256 and size in `site/app/site.ts`, then run `node site/scripts/verify-release.mjs`.
4. Publish the GitHub release with the installer and its `SHA256SUMS.txt`. Do this before the website goes live, because the website links to it.
5. Merge to `main`. Vercel publishes the site, and installed copies find the update within six hours.
6. Run `node site/scripts/verify-release.mjs --live`, and update an older copy from its own window.

## If something is wrong

Set the channel’s JSON back to `{"current":true}` and remove its numbered installer. That stops new downloads but doesn’t recall the ones already made. Fix the problem and release a higher build number.
