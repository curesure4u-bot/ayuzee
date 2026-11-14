import type { Root, Heading, RootContent } from 'mdast';
import ReactMarkdown from 'react-markdown';

/** Keep untrusted lesson headings below the surrounding course/lesson headings. */
export function SafeLesson({ body, headingLevel = 5 }: { body: string; headingLevel?: 5 | 6 }) {
 const normalizeHeadings = () => (tree: Root) => {
  const headings: Heading[] = [];
  const visit = (node: Root | RootContent) => {
   if (node.type === 'heading') headings.push(node);
   if ('children' in node) node.children.forEach(child => visit(child as RootContent));
  };
  visit(tree);
  const firstLevel = Math.min(...headings.map(node => node.depth));
  headings.forEach(node => { node.depth = Math.min(6, headingLevel + node.depth - firstLevel) as Heading['depth']; });
 };
 return <div className="course-prose"><ReactMarkdown skipHtml remarkPlugins={[normalizeHeadings]} components={{
  img: ({ alt }) => <span>{alt ? '[Image: ' + alt + ']' : '[Image omitted]'}</span>,
  a: ({ href, children }) => {
   let url: URL;
   try { url = new URL(href ?? ''); } catch { return <span>{children}</span>; }
   return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
    ? <a href={url.href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{children}</a>
    : <span>{children}</span>;
  },
 }}>{body}</ReactMarkdown></div>;
}
