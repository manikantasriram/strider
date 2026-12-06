import type { Metadata } from 'next';
import Link from 'next/link';
import { Footer, Header } from './components/Chrome';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="wrap notfound">
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3.6rem)' }}>
          This page scrolled off the strip.
        </h1>
        <p className="lede">The address may be mistyped, or the page has moved. Everything about Strider is on the home page.</p>
        <p>
          <Link className="btn btn-primary" href="/">
            Go to the home page
          </Link>
        </p>
      </main>
      <Footer />
    </>
  );
}
