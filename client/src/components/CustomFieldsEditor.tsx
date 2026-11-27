// Vlastní vlastnosti objektu ve tvaru klíč – hodnota (např. "Age" – "42").
import { createCustomField, type CustomField, type EntityRef } from '../../../shared/src/index.ts';
import { patchEntity } from '../store/projectStore.ts';

interface Props {
  entityRef: EntityRef;
  fields: CustomField[];
}

export function CustomFieldsEditor({ entityRef, fields }: Props) {
  const set = (next: CustomField[], mergeKey?: string) =>
    patchEntity<{ customFields: CustomField[] }>(entityRef, { customFields: next }, mergeKey);

  const change = (id: string, patch: Partial<CustomField>, field: 'key' | 'value') =>
    set(
      fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      `${entityRef.id}.custom.${id}.${field}`,
    );

  return (
    <div className="field">
      <span className="label">Custom fields</span>
      {fields.map((f) => (
        <div key={f.id} className="row">
          <input
            className="input"
            style={{ flex: '0 0 35%' }}
            placeholder="Property (e.g. Age)"
            value={f.key}
            onChange={(e) => change(f.id, { key: e.target.value }, 'key')}
          />
          <input
            className="input"
            placeholder="Value"
            value={f.value}
            onChange={(e) => change(f.id, { value: e.target.value }, 'value')}
          />
          <button className="btn ghost icon" title="Remove field" onClick={() => set(fields.filter((x) => x.id !== f.id))}>
            ×
          </button>
        </div>
      ))}
      <div>
        <button className="btn small" onClick={() => set([...fields, createCustomField()])}>
          + Add field
        </button>
      </div>
    </div>
  );
}
