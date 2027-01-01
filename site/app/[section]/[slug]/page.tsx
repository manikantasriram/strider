import type { Metadata } from 'next';
import { ARTICLES } from '../../articles';
import { Doc, Download } from '../../components/Chrome';

type Props = { params: Promise<{ section: string; slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(ARTICLES).map(path => { const [section, slug] = path.split('/'); return { section, slug }; });
}
const find = async ({ params }: Props) => { const { section, slug } = await params; return { path: `/${section}/${slug}/`, ...ARTICLES[`${section}/${slug}`] }; };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { path, title, text } = await find(props);
  return { title, description: text, alternates: { canonical: path }, openGraph: { title, description: text, url: path, type: 'article' } };
}

export default async function Article(props: Props) {
  const { title, text, parts } = await find(props);
  return (
    <Doc title={title} intro={text}>
      {parts.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
      <h2>Try it</h2>
      <p>Strider is free and open source, for Windows 10 and 11.</p>
      <div className="cta-row"><Download /><a href="/#demo">Try the strip in your browser</a></div>
    </Doc>
  );
}
