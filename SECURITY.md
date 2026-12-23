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
