import { APP_VERSION, DOWNLOAD_URL, CHECKOUT_URL, DESCRIPTION, PRICE, SITE_URL } from '../site';

export const productFaq = [
  ['Can I use Strider without learning shortcuts?', 'Yes. Open Home to pair windows and save layouts. You can also enable Ctrl+Alt plus the mouse wheel in General to scroll along the strip. Touchpad gestures are optional.'],
  ['What happens when I unplug my monitor?', 'You can save a workspace for each display setup and link it under Automation → Displays. If an app stays off-screen, choose Bring back off-screen windows from the tray menu. Display profiles are in beta.'],
  ['Can I switch tiling off?', 'Choose Pause tiling in the tray to restore your windows. In Settings → General you can also pause for 15, 30 or 60 minutes, or quit Strider completely.'],
  ['How do I install Strider?', 'Strider runs on Windows 11 or Windows 10 version 2004 or later on x64. Download the Windows installer, run Setup and open Strider to start your seven-day trial.'],
  ['What happens after seven days?', 'Tiling pauses. Your windows and saved layouts stay on your PC. Buy a $12 licence and enter the key in Settings → Licence to continue. There is no automatic charge.'],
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
      downloadUrl: new URL(DOWNLOAD_URL, SITE_URL).href,
      author: { '@type': 'Person', name: 'Manikanta Sriram' },
      image: new URL('/opengraph-image', SITE_URL).toString(),
      screenshot: new URL('/strider-settings-preview.webp', SITE_URL).toString(),
      featureList: ['Scrolling strip', 'Quick Pair', 'Bento Grid', 'Custom zones', 'Saved layouts', 'Full screen and compact views', 'Quick restore', 'Search across displays', 'Workspace links', 'Adaptive window widths', 'Display profiles'],
      description: DESCRIPTION,
      url: SITE_URL,
      isAccessibleForFree: false,
      ...(CHECKOUT_URL ? { offers: {
        '@type': 'Offer', price: PRICE, priceCurrency: 'USD', url: CHECKOUT_URL,
      } } : {}),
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
