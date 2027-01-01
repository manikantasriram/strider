import type { Metadata } from 'next';
import { Doc } from '../components/Chrome';
import { JsonLd } from '../components/Schema';
import { AUTHOR, AUTHOR_URL, COFFEE_URL, REPO_URL, SITE_URL, SUPPORT_EMAIL } from '../site';

export const metadata: Metadata = {
  title: 'About',
  description: 'Why Strider exists, and about its creator, Manikanta Sriram, a frontend developer who works with React and TypeScript.',
  alternates: { canonical: '/about/' },
};

export default function About() {
  return (
    <Doc title="About Strider">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'ProfilePage', url: `${SITE_URL}/about/`, mainEntity: { '@type': 'Person', name: AUTHOR, url: AUTHOR_URL, jobTitle: 'Frontend developer', knowsAbout: ['React', 'TypeScript', 'Rust'], sameAs: ['https://github.com/manikantasriram'] } }} />
      <p>Most window managers cut the screen into slices, so every app you open makes the others smaller. On Linux, PaperWM and niri showed another way: let the windows run past the edge of the screen, and move the view instead. Strider brings that to Windows, with a window where you can see and change everything.</p>
      <h2 id="creator">Who makes it</h2>
      <p>I’m {AUTHOR}, a frontend developer with over three years of experience building production web interfaces with React and TypeScript, including for hospitality companies. I like the place where careful interfaces meet desktop engineering.</p>
      <p>I made Strider because working on Windows felt cramped. I wanted each app to have the room it needs, and I wanted to get to any of them without thinking about it. The part that arranges windows is written in Rust, and the part you see is React.</p>
      <ul>
        <li><a href={AUTHOR_URL}>My portfolio</a></li>
        <li><a href="https://github.com/manikantasriram">My GitHub profile</a></li>
        <li><a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></li>
        <li><a href={COFFEE_URL}>Buy me a coffee</a></li>
      </ul>
      <h2>What it promises</h2>
      <ul>
        <li>Your windows come back when you pause or quit.</li>
        <li>It uses Windows’ documented features and puts nothing inside your other programs.</li>
        <li>It doesn’t track you.</li>
        <li>It’s free, and <a href={REPO_URL}>the code is open</a>.</li>
      </ul>
      <p>Strider isn’t affiliated with Microsoft. Windows is a trademark of Microsoft Corporation.</p>
    </Doc>
  );
}
