# Strider website

Next.js exports static pages into `site/out`. Vercel deploys `main` at [striderwm.vercel.app](https://striderwm.vercel.app/). Use Node.js 22 and Python 3. From the repository root run the following commands.

```sh
npm --prefix site ci
npm --prefix site run dev
```

## Verify a release

```sh
node --experimental-strip-types --test site/scripts/checkout-check.mjs
npm --prefix site run build
node --experimental-strip-types site/scripts/verify-release.mjs
python scripts/check-checkout-site.py
```

The [website workflow](../.github/workflows/stage-desktop-release.yml) checks both checkout configurations. On develop it also runs Chrome across phone, tablet and desktop widths. On main it checks the live download, checksum, release pages, sitemap and both update channels.

## Configuration

- `app/site.ts` defines the version, free RC1 GitHub download URL and verified SHA-256. Keep it aligned with the published installer.
- Checkout is disabled in the free MIT-licensed edition. Do not re-enable legacy paid checkout or trial copy.
- `NEXT_PUBLIC_SITE_URL` sets the canonical origin. Review installer and updater URLs before changing domains.
- All public variables are visible to visitors. Keep private keys, API credentials and customer data outside the static site.

See the [release procedure](../docs/RELEASING.md) before replacing an installer or publishing an update.
