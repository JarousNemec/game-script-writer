import { Link } from 'react-router';
import type { Area } from '../../../../shared/src/index.ts';
import { EntityEditor } from '../../components/EntityEditor.tsx';
import { EntitySelect } from '../../components/EntitySelect.tsx';
import { sectionPath } from '../../lib/navigation.ts';
import { patchEntity, useProject } from '../../store/projectStore.ts';
import styles from './story.module.scss';

export function AreaDetail({ area, onAddLevel }: { area: Area; onAddLevel: () => void }) {
  const project = useProject();
  const ref = { kind: 'area' as const, id: area.id };
  return (
    <EntityEditor
      key={area.id}
      entityRef={ref}
      entity={area}
      afterDeletePath={sectionPath(project.id, 'story')}
      descriptionPlaceholder="What is this part of the world about? What happens here in the story?"
      deleteWarning={
        area.levels.length > 0 ? `All ${area.levels.length} levels of this area and their scenes will be deleted too.` : undefined
      }
      header={
        <EntitySelect
          label="Place"
          kind="place"
          value={area.placeId}
          onChange={(id) => patchEntity<Area>(ref, { placeId: id })}
          emptyLabel="— not linked to a place —"
        />
      }
    >
      <div className="field">
        <div className="section-title">
          <span className="label">Levels</span>
          <button className="btn small" onClick={onAddLevel}>
            + Level
          </button>
        </div>
        {area.levels.length === 0 ? (
          <p className="muted small">No levels yet.</p>
        ) : (
          <ol className={styles.simpleList}>
            {area.levels.map((level) => (
              <li key={level.id}>
                <Link to={sectionPath(project.id, 'story', level.id)}>{level.name || '(unnamed level)'}</Link>
                {level.description && <span className="muted"> – {level.description}</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </EntityEditor>
  );
}
