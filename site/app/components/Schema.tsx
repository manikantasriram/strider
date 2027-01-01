import { FAQ } from '../faq';
import { APP_VERSION, AUTHOR, AUTHOR_URL, DESCRIPTION, DOWNLOAD_URL, INSTALLER_SIZE, SITE_URL } from '../site';

const on = (path: string) => new URL(path, SITE_URL).href;

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export default function Schema() {
  return <JsonLd data={{
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', name: 'Strider', url: SITE_URL },
      {
        '@type': 'SoftwareApplication', '@id': on('/#software'), name: 'Strider', description: DESCRIPTION, url: SITE_URL,
        applicationCategory: 'UtilitiesApplication', operatingSystem: 'Windows 10 version 2004 or later, Windows 11 (x64)',
        softwareVersion: APP_VERSION, downloadUrl: DOWNLOAD_URL, installUrl: on('/install/'), releaseNotes: on('/release-notes/'), softwareHelp: on('/guide/'),
        ...(INSTALLER_SIZE && { fileSize: INSTALLER_SIZE }),
        image: on('/opengraph-image'), screenshot: on('/media/home-light.webp'),
        isAccessibleForFree: true, license: 'https://opensource.org/license/mit', offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        author: { '@type': 'Person', name: AUTHOR, url: AUTHOR_URL },
      },
      { '@type': 'FAQPage', mainEntity: FAQ.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) },
    ],
  }} />;
}
