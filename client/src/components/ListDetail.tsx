// Společné rozložení sekce: seznam objektů vlevo, detail vybraného vpravo.
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import styles from './ListDetail.module.scss';
import { SortableList } from './SortableList.tsx';

export interface ListItem {
  id: string;
  name: string;
  subtitle?: string;
  accent?: string;
  leading?: ReactNode;
}

interface ListDetailProps {
  title: string;
  // Jedna věta pro začátečníka: k čemu sekce slouží.
  intro: string;
  items: ListItem[];
  selectedId: string | undefined;
  itemPath: (id: string) => string;
  addLabel: string;
  onAdd: () => void;
  onMove?: (from: number, to: number) => void;
  listHeader?: ReactNode;
  children: ReactNode;
}

export function ListDetail({
  title,
  intro,
  items,
  selectedId,
  itemPath,
  addLabel,
  onAdd,
  onMove,
  listHeader,
  children,
}: ListDetailProps) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) => i.name.toLowerCase().includes(q) || i.subtitle?.toLowerCase().includes(q))
    : items;
  // Řazení přetažením jen nad celým seznamem, ne nad vyfiltrovaným.
  const sortable = onMove && !q;

  const renderItem = (item: ListItem) => (
    <Link
      to={itemPath(item.id)}
      className={`${styles.item} ${item.id === selectedId ? styles.selected : ''}`}
      style={item.accent ? { borderLeftColor: item.accent } : undefined}
    >
      {item.leading}
      <span className={styles.itemText}>
        <span className={styles.itemName}>{item.name || '(unnamed)'}</span>
        {item.subtitle && <span className={styles.itemSubtitle}>{item.subtitle}</span>}
      </span>
    </Link>
  );

  return (
    <div className={styles.layout}>
      <aside className={styles.list}>
        <div className={styles.listHead}>
          <h2>{title}</h2>
          <button className="btn primary small" onClick={onAdd}>
            + {addLabel}
          </button>
        </div>
        {listHeader}
        {items.length > 6 && (
          <input
            className="input"
            placeholder="Filter…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ height: 30 }}
          />
        )}
        <div className={styles.items}>
          {filtered.length === 0 && <p className="empty small">{q ? 'Nothing matches.' : intro}</p>}
          {sortable ? (
            <SortableList items={filtered} onMove={onMove} renderItem={renderItem} className={styles.itemsInner} />
          ) : (
            <div className={styles.itemsInner}>
              {filtered.map((item) => (
                <div key={item.id}>{renderItem(item)}</div>
              ))}
            </div>
          )}
        </div>
      </aside>
      <section className={styles.detail}>
        {selectedId ? (
          children
        ) : (
          <div className={styles.placeholder}>
            <p>{intro}</p>
            <p className="muted small">
              {items.length > 0 ? 'Select an item on the left, or add a new one.' : `Click “+ ${addLabel}” to start.`}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
