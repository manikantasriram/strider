'use client';

import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';

const family = process.env.NEXT_PUBLIC_STORE_PACKAGE_FAMILY_NAME?.trim();
// Microsoft's documented format is ms-settings:appsfeatures-app?<PFN>.
// A named query parameter can redirect Windows back to the generic list.
const direct = family && /^[a-z0-9.-]{3,50}_[a-z0-9]{13}$/i.test(family);

export default function WindowsSettings() {
  const [windows, setWindows] = useState(false);
  useEffect(() => setWindows(/Windows NT/i.test(navigator.userAgent)), []);
  if (!windows) return null;
  return <a className="btn btn-primary windows-settings"
    href={direct ? 'ms-settings:appsfeatures-app?' + family : 'ms-settings:appsfeatures'}>
    <Settings aria-hidden size={17} />{direct ? 'Open Strider in Windows Settings' : 'Open Installed apps'}
  </a>;
}
