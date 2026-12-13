import { APP_VERSION, DESCRIPTION, STORE_URL, SITE_URL } from '../site';

export const productFaq = [
  ['How do I install Strider?', STORE_URL ? 'Buy and install Strider through Microsoft Store. You need Windows 11 or Windows 10 version 2004 or later on x64.' : 'Strider 1.0 is coming to Microsoft Store. The browser demo is available now. Windows 11 or Windows 10 version 2004 or later on x64 is required.'],
  ['Does Strider support Adobe creative apps?', 'Photoshop, Premiere Pro and After Effects have reported tiling issues. If you depend on those apps, wait for verified support before buying.'],
  ['How do Strider’s CapsLock shortcuts work?', 'Hold CapsLock and press an arrow key to move focus, B for Bento Grid, O for Overview or Space to search for a window. Shift+CapsLock toggles normal Caps Lock.'],
] as const;

export default function ProductSchema() {
  const data = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Strider', url: SITE_URL },
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Strider',
      operatingSystem: 'Windows 10 version 2004 or later, Windows 11 (x64)',
      applicationCategory: 'UtilitiesApplication',
      softwareVersion: APP_VERSION,
      author: { '@type': 'Person', name: 'Manikanta Sriram' },
      image: new URL('/opengraph-image', SITE_URL).toString(),
      screenshot: new URL('/media/home.webp', SITE_URL).toString(),
      featureList: ['Scrolling strip', 'Quick Pair', 'Bento Grid', 'Custom zones', 'Saved layouts', 'Full screen and compact views', 'Quick restore', 'Search across displays', 'Workspace links', 'Adaptive window widths', 'Display profiles'],
      description: DESCRIPTION,
      url: SITE_URL,
      isAccessibleForFree: false,
      ...(STORE_URL ? {installUrl: STORE_URL} : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: productFaq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
    },
  ];
  return data.map(item => (
    <script key={item['@type']} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(item).replace(/</g, '\\u003c') }} />
  ));
}
