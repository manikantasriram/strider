# Security

Please report vulnerabilities privately to [strider.support@gmail.com](mailto:strider.support@gmail.com) with “Strider security” in the subject. Include the version, what happens, and the smallest steps that show it. Leave out window titles, file paths and anything else that is private.

Only the latest version gets fixes.

## What protects you

- **Updates are signed.** The public key is built into Strider. Each update’s signature covers its channel, build number, size and SHA-256, and Strider refuses anything that doesn’t match or isn’t newer. The private key stays on the developer’s PC.
- **A bad update is undone.** If a new version doesn’t start, the installer puts the previous one back.
- **It runs as you.** Strider never asks for administrator rights, and can’t control programs that have them.
- **Links are limited.** A `strider://` link can arrange windows, but can’t quit Strider, save anything or open a file.
- **No telemetry.** Strider goes online only to look for updates, and you can turn that off.

## What to know

The installer has no Authenticode certificate, so Windows can’t tell you who published it. Download it only from the [GitHub releases](https://github.com/manikantasriram/strider/releases) or the [website](https://striderwm.vercel.app/install/), and compare its SHA-256 with the published one.

Saved layouts and the last session include app names and window titles. They are ordinary files in your Windows account.
