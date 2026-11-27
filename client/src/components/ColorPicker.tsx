// Výběr barvy z pevné palety map; "Default" = barva podle druhu prvku.
import { MAP_COLORS, type MapColor } from '../../../shared/src/index.ts';
import { MAP_PALETTE } from '../lib/mapColors.ts';
import styles from './ColorPicker.module.scss';

interface Props {
  label?: string;
  value: MapColor | null;
  onChange: (color: MapColor | null) => void;
  allowDefault?: boolean;
}

export function ColorPicker({ label = 'Color', value, onChange, allowDefault = true }: Props) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className={styles.swatches}>
        {allowDefault && (
          <button
            type="button"
            className={`${styles.swatch} ${styles.default} ${value === null ? styles.active : ''}`}
            title="Default"
            onClick={() => onChange(null)}
          >
            A
          </button>
        )}
        {MAP_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`${styles.swatch} ${value === c ? styles.active : ''}`}
            style={{ background: MAP_PALETTE[c].soft, borderColor: MAP_PALETTE[c].stroke }}
            title={MAP_PALETTE[c].label}
            onClick={() => onChange(c)}
          />
        ))}
      </div>
    </div>
  );
}
