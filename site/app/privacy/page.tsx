import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import { AUTHOR, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What Strider reads and stores on your PC, when it goes online, and what this website measures.',
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <Doc title="Privacy" intro="Strider has no account, no ads and no usage tracking. What it knows about your windows stays on your PC.">
      <p>Last changed on 1 January 2027. Strider is made by {AUTHOR}.</p>
      <h2>On your PC</h2>
      <p>To arrange windows, Strider reads their titles, program names, positions and which one is in use, along with your display setup. Titles can include the name of a document or website.</p>
      <p>It listens for its own shortcuts, mouse movement, the wheel and touchpad swipes. It doesn’t record what you type and doesn’t take screenshots. The overview shows live pictures drawn by Windows, and Strider doesn’t save them.</p>
      <p>Your settings, saved layouts, last session and error log are files in your Windows account. Layouts and the session include app names and window titles. Anyone who can use your account can read them. Hide titles on the Home page covers them in Strider’s window only.</p>
      <h2>When Strider goes online</h2>
      <p>It contacts this website at startup and every six hours to look for an update, and downloads one if you allow it. As with any download, the web host sees your IP address. Turn this off under Settings, Updates and help.</p>
      <p>Versions before the free edition could store an activation record and check it with Dodo Payments. This version does neither.</p>
      <h2>This website</h2>
      <p>Vercel hosts the site and processes IP addresses and browser requests to deliver it. We use Vercel’s Web Analytics and Speed Insights to count page views and measure loading times, without search terms or other details in the address. The installer is downloaded from GitHub, which has its own privacy policy. Your browser remembers whether you chose the light or dark theme. See <a href="https://vercel.com/legal/privacy-policy">Vercel’s privacy policy</a>.</p>
      <h2>If you write to us</h2>
      <p>We use your address and what you send to answer you, and keep it only as long as that needs. Cover private details in screenshots. To see, correct or delete what we hold, write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
    </Doc>
  );
}
