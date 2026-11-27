// Rám detailu objektu: jméno, popis, poznámky, obrázek, vlastní pole, "Used in" a mazání.
// Pole specifická pro daný druh se vkládají jako children.
import type { ReactNode } from 'react';
import type { BaseEntity, EntityRef } from '../../../shared/src/index.ts';
import { patchEntity } from '../store/projectStore.ts';
import { ImagePicker } from './AssetPicker.tsx';
import { CustomFieldsEditor } from './CustomFieldsEditor.tsx';
import { DeleteEntityButton } from './DeleteEntityButton.tsx';
import styles from './EntityEditor.module.scss';
import { TextArea } from './Fields.tsx';
import { KindBadge } from './KindBadge.tsx';
import { UsedIn } from './UsedIn.tsx';

interface EntityEditorProps {
  entityRef: EntityRef;
  entity: BaseEntity;
  afterDeletePath: string;
  descriptionPlaceholder?: string;
  deleteWarning?: string;
  // Obsah nad popisem (např. role postavy).
  header?: ReactNode;
  children?: ReactNode;
  side?: ReactNode;
  breadcrumb?: ReactNode;
}

export function EntityEditor({
  entityRef,
  entity,
  afterDeletePath,
  descriptionPlaceholder,
  deleteWarning,
  header,
  children,
  side,
  breadcrumb,
}: EntityEditorProps) {
  const patch = (field: string, value: unknown) =>
    patchEntity<Record<string, unknown>>(entityRef, { [field]: value }, `${entity.id}.${field}`);

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        {breadcrumb && <div className={styles.breadcrumb}>{breadcrumb}</div>}
        <div className="row">
          <KindBadge kind={entityRef.kind} />
        </div>
        <input
          className={styles.nameInput}
          value={entity.name}
          placeholder="Name"
          onChange={(e) => patch('name', e.target.value)}
        />
      </div>
      <div className={styles.columns}>
        <div className="stack">
          {header}
          <TextArea
            label="Description"
            value={entity.description}
            rows={4}
            placeholder={descriptionPlaceholder}
            onChange={(v) => patch('description', v)}
          />
          {children}
          <TextArea
            label="Notes"
            value={entity.notes}
            rows={3}
            placeholder="Anything else: ideas, open questions, references…"
            onChange={(v) => patch('notes', v)}
          />
        </div>
        <div className={`stack ${styles.side}`}>
          <ImagePicker value={entity.imageAssetId} onChange={(id) => patch('imageAssetId', id)} />
          {side}
          <CustomFieldsEditor entityRef={entityRef} fields={entity.customFields} />
          <UsedIn targetId={entity.id} />
          <div>
            <DeleteEntityButton
              entityRef={entityRef}
              name={entity.name}
              afterDeletePath={afterDeletePath}
              extraWarning={deleteWarning}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
