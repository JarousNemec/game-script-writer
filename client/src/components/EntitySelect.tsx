// Výběr jednoho / více objektů daného druhu z projektu.
import { KIND_LABELS, listEntities, type EntityKind } from '../../../shared/src/index.ts';
import { useProject } from '../store/projectStore.ts';
import { Field } from './Fields.tsx';

interface EntitySelectProps {
  label?: string;
  kind: EntityKind;
  value: string | null;
  onChange: (id: string | null) => void;
  emptyLabel?: string;
  excludeId?: string;
}

export function EntitySelect({ label, kind, value, onChange, emptyLabel, excludeId }: EntitySelectProps) {
  const project = useProject();
  const entities = listEntities(project, kind).filter((e) => e.id !== excludeId);
  return (
    <Field label={label}>
      <select className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{emptyLabel ?? `— no ${KIND_LABELS[kind].singular.toLowerCase()} —`}</option>
        {entities.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name || '(unnamed)'}
          </option>
        ))}
      </select>
    </Field>
  );
}

interface EntityMultiSelectProps {
  label?: string;
  kind: EntityKind;
  value: string[];
  onChange: (ids: string[]) => void;
}

export function EntityMultiSelect({ label, kind, value, onChange }: EntityMultiSelectProps) {
  const project = useProject();
  const entities = listEntities(project, kind);
  const byId = new Map(entities.map((e) => [e.id, e]));
  const available = entities.filter((e) => !value.includes(e.id));
  return (
    <Field label={label} group>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {value.map((id) => (
          <span key={id} className="chip">
            {byId.get(id)?.name || '(unnamed)'}
            <button type="button" aria-label="Remove" onClick={() => onChange(value.filter((v) => v !== id))}>
              ×
            </button>
          </span>
        ))}
        <select
          className="select"
          style={{ width: 'auto', minWidth: 140, height: 28 }}
          value=""
          onChange={(e) => e.target.value && onChange([...value, e.target.value])}
          disabled={available.length === 0}
        >
          <option value="">
            {entities.length === 0 ? `No ${KIND_LABELS[kind].plural.toLowerCase()} yet` : '+ Add…'}
          </option>
          {available.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name || '(unnamed)'}
            </option>
          ))}
        </select>
      </div>
    </Field>
  );
}
