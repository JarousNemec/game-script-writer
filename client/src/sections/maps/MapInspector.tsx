// Pravý panel mapy: detail vybraného vztahu / uzlu, nebo nastavení mapy.
import { Link, useNavigate } from 'react-router';
import {
  KIND_LABELS,
  entityName,
  findEntity,
  newId,
  type EntityRef,
  type MindMap,
  type Relation,
} from '../../../../shared/src/index.ts';
import { TextArea, TextField } from '../../components/Fields.tsx';
import { KindBadge } from '../../components/KindBadge.tsx';
import { refPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import { editMap, type MapSelection } from './MapCanvas.tsx';
import styles from './maps.module.scss';

export const RELATION_SUGGESTIONS = [
  'friend of',
  'enemy of',
  'rival of',
  'parent of',
  'sibling of',
  'loves',
  'works for',
  'member of',
  'leader of',
  'owns',
  'lives in',
  'hides in',
  'guards',
  'betrayed',
  'owes',
  'knows the secret of',
  'is looking for',
];

export function RelationSuggestions() {
  return (
    <datalist id="relation-suggestions">
      {RELATION_SUGGESTIONS.map((s) => (
        <option key={s} value={s} />
      ))}
    </datalist>
  );
}

function editRelation(id: string, patch: Partial<Relation>, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const r = draft.relations.find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  }, mergeKey);
}

interface Props {
  map: MindMap;
  selection: MapSelection;
  onSelect: (selection: MapSelection) => void;
  onDeleteMap: () => void;
}

export function MapInspector({ map, selection, onSelect, onDeleteMap }: Props) {
  const project = useProject();

  if (selection?.type === 'edge') {
    const [variant, id] = selection.id.split(':') as [string, string];
    if (variant === 'rel') {
      const relation = project.relations.find((r) => r.id === id);
      if (relation) return <RelationPanel relation={relation} onDeleted={() => onSelect(null)} />;
    }
    if (variant === 'route') {
      const route = project.routes.find((r) => r.id === id);
      if (route) {
        return (
          <div className={styles.inspector}>
            <KindBadge kind="route" />
            <h3>{route.name || '(unnamed route)'}</h3>
            <p className="muted small">
              {entityName(project, route.fromPlaceId ? { kind: 'place', id: route.fromPlaceId } : null)} →{' '}
              {entityName(project, route.toPlaceId ? { kind: 'place', id: route.toPlaceId } : null)}
            </p>
            {route.description && <p>{route.description}</p>}
            <p className="muted small">Routes appear on the map automatically when both places are on it.</p>
            <Link className="btn" to={refPath(project.id, { kind: 'route', id: route.id })}>
              Open route
            </Link>
          </div>
        );
      }
    }
    if (variant === 'link') {
      const link = map.links.find((l) => l.id === id);
      if (link) {
        return (
          <div className={styles.inspector}>
            <h3>Connection</h3>
            <p className="muted small">A simple line on this map only (one end is a free note).</p>
            <TextField
              label="Label"
              value={link.label}
              onChange={(v) =>
                editMap(map.id, (m) => {
                  const l = m.links.find((x) => x.id === id);
                  if (l) l.label = v;
                }, `${id}.label`)
              }
            />
            <div>
              <button
                className="btn danger"
                onClick={() => {
                  editMap(map.id, (m) => void (m.links = m.links.filter((l) => l.id !== id)));
                  onSelect(null);
                }}
              >
                Remove connection
              </button>
            </div>
          </div>
        );
      }
    }
  }

  if (selection?.type === 'node') {
    const node = map.nodes.find((n) => n.id === selection.id);
    if (node?.ref) return <EntityNodePanel map={map} entityRef={node.ref} nodeId={node.id} onSelect={onSelect} />;
    if (node) {
      return (
        <div className={styles.inspector}>
          <h3>Note</h3>
          <p className="muted small">Type directly into the note on the canvas. Connect it to anything by dragging from its dot.</p>
          <div>
            <button
              className="btn danger"
              onClick={() => {
                editMap(map.id, (m) => {
                  m.nodes = m.nodes.filter((n) => n.id !== node.id);
                  m.links = m.links.filter((l) => l.sourceNodeId !== node.id && l.targetNodeId !== node.id);
                });
                onSelect(null);
              }}
            >
              Remove note
            </button>
          </div>
        </div>
      );
    }
  }

  return (
    <div className={styles.inspector}>
      <TextField
        label="Map name"
        value={map.name}
        onChange={(v) => editMap(map.id, (m) => void (m.name = v), `${map.id}.name`)}
      />
      <TextArea
        label="What is this map about?"
        value={map.description}
        rows={3}
        onChange={(v) => editMap(map.id, (m) => void (m.description = v), `${map.id}.description`)}
      />
      <div className={styles.help}>
        <strong>How to use</strong>
        <ul>
          <li>Drag objects from the left panel onto the canvas (or click them).</li>
          <li>Drag from the small dot on an object to another object to describe their relation.</li>
          <li>Click a line to edit or describe the relation.</li>
          <li>Select an object and press Delete to remove it from the map (it stays in the project).</li>
        </ul>
      </div>
      <div>
        <button className="btn danger small" onClick={onDeleteMap}>
          Delete this map
        </button>
      </div>
    </div>
  );
}

function RelationPanel({ relation, onDeleted }: { relation: Relation; onDeleted: () => void }) {
  const project = useProject();
  const maps = project.maps.filter(
    (m) => m.nodes.some((n) => n.ref?.id === relation.from.id) && m.nodes.some((n) => n.ref?.id === relation.to.id),
  ).length;
  return (
    <div className={styles.inspector}>
      <h3>Relation</h3>
      <div className={styles.relationEnds}>
        <Link to={refPath(project.id, relation.from)}>{entityName(project, relation.from)}</Link>
        <span className="muted">→</span>
        <Link to={refPath(project.id, relation.to)}>{entityName(project, relation.to)}</Link>
      </div>
      <TextField
        label="Label"
        value={relation.label}
        placeholder="e.g. betrayed"
        hint="Read it as a sentence: “A label B”."
        onChange={(v) => editRelation(relation.id, { label: v }, `${relation.id}.label`)}
      />
      <TextArea
        label="Description"
        value={relation.description}
        rows={9}
        placeholder="How did it start? How does it show in the game? Does it change during the story – and when? What does the player know about it?"
        onChange={(v) => editRelation(relation.id, { description: v }, `${relation.id}.description`)}
      />
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn small" onClick={() => editRelation(relation.id, { from: relation.to, to: relation.from })}>
          ⇄ Swap direction
        </button>
        <button
          className="btn danger small"
          onClick={() => {
            useProjectStore.getState().update((d) => void (d.relations = d.relations.filter((r) => r.id !== relation.id)));
            onDeleted();
          }}
        >
          Delete relation
        </button>
      </div>
      <p className="muted small">
        Relations are part of the project data – this one shows on {maps} {maps === 1 ? 'map' : 'maps'}, and in “Used in” of both
        objects.
      </p>
    </div>
  );
}

function EntityNodePanel({
  map,
  entityRef,
  nodeId,
  onSelect,
}: {
  map: MindMap;
  entityRef: EntityRef;
  nodeId: string;
  onSelect: (s: MapSelection) => void;
}) {
  const project = useProject();
  const navigate = useNavigate();
  const entity = findEntity(project, entityRef) as { name: string; description?: string } | undefined;
  const onMap = new Set(map.nodes.map((n) => n.ref?.id).filter(Boolean));
  const related = project.relations
    .filter((r) => r.from.id === entityRef.id || r.to.id === entityRef.id)
    .map((r) => ({ relation: r, other: r.from.id === entityRef.id ? r.to : r.from, outgoing: r.from.id === entityRef.id }));
  const missing = related.filter((x) => !onMap.has(x.other.id));
  const node = map.nodes.find((n) => n.id === nodeId);

  // Chybějící příbuzné objekty rozmístí kolem vybraného uzlu.
  const addMissing = () => {
    if (!node) return;
    const unique = [...new Map(missing.map((m) => [m.other.id, m.other])).values()];
    editMap(map.id, (m) => {
      unique.forEach((ref, i) => {
        const angle = (i / unique.length) * Math.PI * 2;
        m.nodes.push({ id: newId(), ref, text: '', x: Math.round(node.x + Math.cos(angle) * 260), y: Math.round(node.y + Math.sin(angle) * 180) });
      });
    });
  };

  return (
    <div className={styles.inspector}>
      <KindBadge kind={entityRef.kind} />
      <h3>{entity?.name || '(unnamed)'}</h3>
      {entity?.description && <p className="small">{entity.description.slice(0, 280)}</p>}
      <div className="row">
        <button className="btn small" onClick={() => navigate(refPath(project.id, entityRef))}>
          Open {KIND_LABELS[entityRef.kind].singular.toLowerCase()}
        </button>
        <button
          className="btn small ghost"
          onClick={() => {
            editMap(map.id, (m) => {
              m.nodes = m.nodes.filter((n) => n.id !== nodeId);
              m.links = m.links.filter((l) => l.sourceNodeId !== nodeId && l.targetNodeId !== nodeId);
            });
            onSelect(null);
          }}
        >
          Remove from map
        </button>
      </div>
      <div className="field">
        <span className="label">Relations ({related.length})</span>
        {related.length === 0 && <span className="muted small">None yet – drag from its dot to another object.</span>}
        <ul className={styles.relationList}>
          {related.map(({ relation, other, outgoing }) => (
            <li key={relation.id}>
              <button className={styles.linkButton} onClick={() => onSelect({ type: 'edge', id: `rel:${relation.id}` })} disabled={!onMap.has(other.id)}>
                {outgoing ? '' : `${entityName(project, other)} `}
                <em>{relation.label || 'related'}</em>
                {outgoing ? ` ${entityName(project, other)}` : ''}
              </button>
              {!onMap.has(other.id) && <span className="muted small"> (not on map)</span>}
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <div>
            <button className="btn small" onClick={addMissing}>
              Add related objects to map
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
