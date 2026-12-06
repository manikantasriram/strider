# Strider website

Marketing site for Strider (Next.js static export, plain CSS, light/dark, Vercel Web Analytics).

- **Launch settings** are all in [`app/site.ts`](app/site.ts): checkout link (Buy buttons say "Coming soon" until it is set),
  Microsoft Store link, direct download link, the product video, prices and the launch end date.
  Each can also be set as a Vercel environment variable with the same `NEXT_PUBLIC_…` name.
- **Interactive demo:** [`app/components/StripDemo.tsx`](app/components/StripDemo.tsx), a small model of the strip,
  bento and zones with the real shortcuts.
- **Media:** put real captures and the tour video in `public/media/` and set `VIDEO_SRC` / `VIDEO_POSTER`.
- **Tests:** see [`TEST-LOG.md`](TEST-LOG.md).

```powershell
npm install
npm run dev     # http://localhost:3000
npm run build   # static site in out/
```
