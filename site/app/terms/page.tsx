import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import { AUTHOR, REPO_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'License',
  description: 'Strider is free, open-source software under the MIT License.',
  alternates: { canonical: '/terms/' },
};

export default function Terms() {
  return (
    <Doc title="License" intro="Strider is free, open-source software under the MIT License.">
      <p>You can use it at home or at work, change it and share it, as long as you keep the copyright notice. It comes without a warranty. Read the <a href={`${REPO_URL}/blob/main/LICENSE`}>full license</a>. Strider is copyright {AUTHOR}.</p>
      <p>If you bought an earlier version, the terms of that purchase still apply. Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your order reference if you need help with it.</p>
    </Doc>
  );
}
