import { type ReactNode } from 'react';
import styles from './Tabs.module.scss';

export interface TabDef {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: TabDef[];
  active: string;
  onChange: (id: string) => void;
  children: ReactNode;
}

export function Tabs({ tabs, active, onChange, children }: TabsProps) {
  return (
    <div className={styles.wrap}>
      <div className={styles.bar} role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            className={`${styles.tab} ${t.id === active ? styles.active : ''}`}
            onClick={() => onChange(t.id)}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && <span className={styles.count}>{t.count}</span>}
          </button>
        ))}
      </div>
      <div className={styles.panel}>{children}</div>
    </div>
  );
}
