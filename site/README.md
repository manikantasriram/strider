# Strider website

Use Node 22, `npm ci` and `npm run build`. Next exports static pages into `out`. Vercel deploys `main`.

Checkout is closed by default. The site shows the browser demo, compatibility and the one-time price while the installer is being validated. The Windows installer and ZIP must stay outside the public site.

The purchase buttons use the live Strider product at Dodo Payments when `NEXT_PUBLIC_DODO_SALES_LIVE=true` at build time. Before setting it on Vercel production, attach the tested ZIP as a Digital Files entitlement, confirm checkout displays the correct $12 USD one-time offer and verify email and customer-portal delivery with a test purchase. Redeploy after changing the setting. A visit to `/thanks/` only displays instructions.

Run `node --test site/scripts/checkout-check.mjs` from the repo root to check the configuration. Run `python scripts/check-checkout-site.py` after a site build with the same environment setting to verify the generated pages and links.
