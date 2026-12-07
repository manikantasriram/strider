import { APP_VERSION, DESCRIPTION, DOWNLOAD_URL, LAUNCH_ENDS, LAUNCH_PRICE, PRICE, SITE_URL } from '../site';

export const productFaq = [
  ['How do I install Strider?', 'Download the Windows x64 installer and run it on Windows 10 (1809 or later) or Windows 11. Strider opens from the system tray.'],
  ['Why does Windows show a SmartScreen warning?', 'Strider currently ships an unsigned installer. Download it from the official Strider website and compare its SHA-256 with the published checksum before running it.'],
  ['How do Strider’s CapsLock shortcuts work?', 'Hold CapsLock and press an arrow key to move focus, B for Bento Grid, O for Overview or Space to search for a window. Shift+CapsLock toggles normal Caps Lock.'],
  ['How long does the free trial last?', 'The full-featured trial lasts 14 days from first launch. When it ends, Strider restores your windows and requires a licence to resume arranging them.'],
  ['Can I use a Personal licence on more than one PC?', 'A Personal licence activates on one PC at a time. Deactivate it in Settings → Licence before moving it to a different PC.'],
] as const;

export default function ProductSchema() {
  const launch = Date.now() <= Date.parse(`${LAUNCH_ENDS}T23:59:59Z`);
  const data = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Strider', url: SITE_URL },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Strider',
      operatingSystem: 'Windows 10, Windows 11 (x64)',
      applicationCategory: 'UtilitiesApplication',
      softwareVersion: APP_VERSION,
      description: DESCRIPTION,
      url: SITE_URL,
      downloadUrl: new URL(DOWNLOAD_URL, SITE_URL).toString(),
      offers: [
        { '@type': 'Offer', name: '14-day free trial', price: '0', priceCurrency: 'USD' },
        { '@type': 'Offer', name: 'Personal (one PC)', price: String(launch ? LAUNCH_PRICE : PRICE), priceCurrency: 'USD', ...(launch ? { priceValidUntil: LAUNCH_ENDS } : {}) },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: productFaq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
    },
  ];
  return data.map(item => (
    <script key={item['@type']} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(item).replace(/</g, '\u003c') }} />
  ));
}
