# Strider website

Use Node 22, npm ci and npm run build. Next exports static pages into out. Vercel deploys main.

Before publication the install page explains compatibility, planned USD pricing and the browser demo. There is no installer endpoint or payment form. After the Microsoft Store listing is published, set NEXT_PUBLIC_MICROSOFT_STORE_ID to the 12-character product ID and NEXT_PUBLIC_STORE_LIVE to true in Vercel. Redeploy and confirm the Store URL, price and publisher manually. The customer pays Microsoft at the local price.

Site checks run on changes to site. See docs/store-launch.md for package checks, product identity settings and submission notes.

With the Store live, set NEXT_PUBLIC_STORE_PACKAGE_FAMILY_NAME to Partner Center’s exact package family name to link directly to Strider in Windows Settings. Without this value the support page opens Installed apps. Both paths leave removal to the user.
