# The Strider website

A Next.js site exported as plain files. Vercel publishes `main` at [striderwm.vercel.app](https://striderwm.vercel.app/).

```powershell
cd site
npm ci
npm run dev
```

After `npm run build`, run `npm run check`. It opens every page in Microsoft Edge in both themes and at six widths, and checks links, accessibility, pictures, the demo and the shortcut list. It needs `npm ci` in `app` first.

- `app/site.ts` holds the version, download address and checksum. Vercel refuses to build without the checksum.
- `app/shortcuts-data.ts` must match the shortcuts in `crates/core/src/wm.rs`.
- `public/updates` is what installed copies read to update themselves. See [docs/RELEASING.md](../docs/RELEASING.md).
- `public/media` holds screenshots of the app with its sample data, in both themes.
