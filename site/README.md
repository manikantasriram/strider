# Strider website

Use Node 22, `npm ci` and `npm run build`. Next exports static pages into `out`. Vercel deploys main.

The Windows trial is a versioned static asset under `public/windows`. Use only the direct installer from the matching passing Windows workflow, copy its SHA256SUMS.txt and update INSTALLER_SHA256 in app/site.ts. Dodo Payments supplies the one-PC key. No merchant secret belongs on the site. Setting NEXT_PUBLIC_DODO_SALES_LIVE=false and redeploying disables purchase links while keeping the trial available.

Run `node --experimental-strip-types --test site/scripts/checkout-check.mjs` and `python scripts/check-checkout-site.py` from the repository root after building. Test both checkout modes. Check an anonymous HTTP download and Dodo test checkout before marketing.
