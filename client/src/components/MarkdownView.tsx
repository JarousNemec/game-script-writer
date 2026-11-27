// Vykreslení markdownu (včetně GFM: tabulky, zaškrtávací seznamy, přeškrtnutí).
// react-markdown surové HTML nevykresluje, takže vložený text nemůže spustit skript.
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styles from './MarkdownView.module.scss';

// Odkazy se otevírají mimo aplikaci, ať se neztratí rozepsaná poznámka.
const components: Components = {
  a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
};

export function MarkdownView({ source, emptyText = 'Nothing here yet.' }: { source: string; emptyText?: string }) {
  if (!source.trim()) return <p className="muted">{emptyText}</p>;
  return (
    <div className={styles.markdown}>
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </Markdown>
    </div>
  );
}
