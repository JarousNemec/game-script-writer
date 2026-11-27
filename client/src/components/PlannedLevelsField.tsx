// Plánovaný počet levelů s volbou "nekonečno" pro hry s procedurálně generovanými levely.
import { useRef, type ReactNode } from 'react';
import styles from './PlannedLevelsField.module.scss';

interface Props {
  label?: string;
  // null = nekonečno
  value: number | null;
  onChange: (value: number | null) => void;
  max?: number;
  hint?: ReactNode;
}

export function PlannedLevelsField({ label = 'Planned levels', value, onChange, max = 200, hint }: Props) {
  const endless = value === null;
  // Poslední zadané číslo, ať se po vypnutí nekonečna vrátí.
  const lastNumber = useRef(value ?? 5);
  if (value !== null) lastNumber.current = value;

  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className={styles.row}>
        {endless ? (
          <span className={styles.infinity} title="Endless – levels are generated procedurally">
            ∞
          </span>
        ) : (
          <input
            className={`input ${styles.number}`}
            type="number"
            min={0}
            max={max}
            value={value}
            onChange={(e) => onChange(Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))))}
          />
        )}
        <label className={`checkbox ${styles.toggle}`}>
          <input type="checkbox" checked={endless} onChange={(e) => onChange(e.target.checked ? null : lastNumber.current)} />
          Endless (procedural)
        </label>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
