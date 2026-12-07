import type { Metadata } from 'next';
import { landingPages } from '../landing-pages';
import { Footer, Header } from './Chrome';
import { DownloadButtons } from './GetButtons';

type Route = keyof typeof landingPages;

export function landingMetadata(route: Route): Metadata {
  const [title, description] = landingPages[route];
  const url = `/${route}/`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url }, twitter: { title, description } };
}

export default function FeatureLanding({ route }: { route: Route }) {
  const [title, description, sections] = landingPages[route];
  return (
    <>
      <Header />
      <main id="main" className="doc">
        <article className="wrap">
          <p className="eyebrow">Strider for Windows</p>
          <h1>{title}</h1>
          <p className="intro">{description}</p>
          {sections.map(([heading, text]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{text}</p>
            </section>
          ))}
          <div className="cta-row">
            <DownloadButtons />
            <a className="btn" href="/guide/">Read the user guide</a>
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
}
