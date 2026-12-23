# Security policy

Report vulnerabilities privately to [strider.support@gmail.com](mailto:strider.support@gmail.com) with “Strider security” in the subject. The current supported release is **1.0.0** for Windows x64. Reports about the website, Windows app and updater are welcome. The free open-source edition is undergoing validation; the current installer remains a legacy build.

Include the affected version and build, Windows version, expected and observed behaviour, impact and the smallest safe reproduction. Redact window titles, usernames, file paths and order information. Never include licence keys, private keys, credentials, customer records or payment details. Use a test account and synthetic data.

## Distribution

- Obtain Setup from the [official installation page](https://striderwm.vercel.app/install/). Compare its SHA-256 with the published checksum. Stop and report mismatches. A checksum alone cannot establish publisher identity.
- Build 1 has no Windows Authenticode certificate. Keep Windows security protections enabled.
- In-app updates use a separate public key embedded in Strider. The release signature binds the channel, build, size and installer digest. Reject unexpected changes to the public key, update origin or signature checks during review.
- Keep private signing material in the owner's Windows account. No private signing key, merchant credential or customer information belongs in the client, static export, issue tracker or CI logs.

## Response

Reproduce in isolation, determine affected builds and preserve relevant checksums. If distribution is suspect, suspend the affected feed and download, investigate and publish verified recovery instructions. If the signing key is compromised, treat the existing update channel as untrusted and establish a separate verified recovery path.

For account questions or billing issues use [product support](https://striderwm.vercel.app/support/).

## Open-source 1.0.0 pre-release security review (23 December 2026)

**Status: preliminary source review, not a complete security clearance.** Windows CI at commit `1ed72b78` passed build, desktop, app compatibility, direct-installer and certification jobs. This does not establish the safety of every dependency or distribution artifact.

- **Updater trust boundary (source reviewed):** `crates/core/src/updates.rs` verifies a signed release manifest, enforces the stable/beta channel, checks build monotonicity, limits download size to 64 MiB, validates SHA-256 and the PE `MZ` header, and launches a fixed locally staged installer with fixed arguments. Confirm the production signing key remains private and validate upgrade behavior on a real Windows machine.
- **Licensing removal (source reviewed):** `app/src-tauri/src/licensing.rs` now implements pause and meeting detection; `Access::allowed()` returns true. The old `crates/core/src/license.rs` and `config/license.json` were removed. Verify fresh installs make no licensing or checkout requests.
- **Certification caveat (requires follow-up):** `scripts/check-certification.py` permits the optional Microsoft *Blocked executables* finding for specific known APIs, command strings and short tokens `cDb`, `dnX`, `reg`. The short-token exception is based on the reported token, **not proof that every occurrence is harmless**. It must not be represented as a complete malware or command-execution audit. Mandatory certification checks and unexpected advisories still fail.
- **Distribution blockers:** Verify the exact release installer SHA-256, complete real-machine install/upgrade/uninstall testing, review dependency advisories (`cargo audit` and npm audit for both `app` and `site`), scan tracked files and repository history for secrets before making the repository public, and confirm the production update feed signatures. No public release should be labeled security-approved until these checks are documented.

