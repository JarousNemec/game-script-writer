// Pravý panel mapy: vlastnosti vybraného vztahu / uzlu / více uzlů, nebo nastavení mapy.
import { Link, useNavigate } from 'react-router';
import {
  KIND_LABELS,
  ZONE_DEFAULT_SIZE,
  alignNodes,
  createMapNode,
  distributeNodes,
  entityName,
  findEntity,
  parentsOf,
  type AlignMode,
  type EntityRef,
  type LineDirection,
  type LineStyle,
  type MapColor,
  type MapNode,
  type MindMap,
  type Relation,
  type Size,
} from '../../../../shared/src/index.ts';
import { ColorPicker } from '../../components/ColorPicker.tsx';
import { TextArea, TextField } from '../../components/Fields.tsx';
import { KindBadge } from '../../components/KindBadge.tsx';
import { refPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import { describePartOfChanges, editMap, editMapLayout, rectOf, type MapSelection } from './MapCanvas.tsx';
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

function editNode(mapId: string, nodeId: string, patch: Partial<MapNode>, mergeKey?: string) {
  editMap(
    mapId,
    (m) => {
      const n = m.nodes.find((x) => x.id === nodeId);
      if (n) Object.assign(n, patch);
    },
    mergeKey,
  );
}

function removeNodes(mapId: string, ids: Set<string>) {
  editMap(mapId, (m) => {
    m.nodes = m.nodes.filter((n) => !ids.has(n.id));
    m.links = m.links.filter((l) => !ids.has(l.sourceNodeId) && !ids.has(l.targetNodeId));
  });
}

interface Props {
  map: MindMap;
  selection: MapSelection;
  onSelect: (selection: MapSelection) => void;
  onDeleteMap: () => void;
  sizeStore: Map<string, Size>;
  onNotify: (message: string) => void;
}

export function MapInspector({ map, selection, onSelect, onDeleteMap, sizeStore, onNotify }: Props) {
  const project = useProject();
  const sizes = (id: string) => sizeStore.get(id);

  if (selection?.type === 'multi') {
    return <MultiPanel map={map} ids={selection.ids} sizeStore={sizeStore} onSelect={onSelect} />;
  }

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
        const edit = (patch: Partial<typeof link>, mergeKey?: string) =>
          editMap(
            map.id,
            (m) => {
              const l = m.links.find((x) => x.id === id);
              if (l) Object.assign(l, patch);
            },
            mergeKey,
          );
        return (
          <div className={styles.inspector}>
            <h3>Connection</h3>
            <p className="muted small">A line on this map only (one end is a note or an area).</p>
            <TextField label="Label" value={link.label} onChange={(v) => edit({ label: v }, `${id}.label`)} />
            <TextArea
              label="Description"
              rows={4}
              value={link.description}
              onChange={(v) => edit({ description: v }, `${id}.description`)}
            />
            <LineLookEditor direction={link.direction} lineStyle={link.lineStyle} color={link.color} onChange={(p) => edit(p)} />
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
    if (node?.nodeType === 'entity' && node.ref) {
      return <EntityNodePanel map={map} node={node} entityRef={node.ref} onSelect={onSelect} sizeStore={sizeStore} onNotify={onNotify} />;
    }
    if (node?.nodeType === 'boundary') {
      const inside = [...parentsOf(map, sizes).values()].filter((p) => p === node.id).length;
      return (
        <div className={styles.inspector}>
          <h3>Area</h3>
          <p className="muted small">
            A colored region of this map. Drag objects into it – they move together with the area. It is only visual and does not
            change the project data.
          </p>
          <TextField label="Title" value={node.title} onChange={(v) => editNode(map.id, node.id, { title: v }, `${node.id}.title`)} />
          <ColorPicker value={node.color} allowDefault={false} onChange={(c) => editNode(map.id, node.id, { color: c })} />
          <p className="muted small">
            {inside} {inside === 1 ? 'item' : 'items'} directly inside.
          </p>
          <div>
            <button
              className="btn danger small"
              onClick={() => {
                removeNodes(map.id, new Set([node.id]));
                onSelect(null);
              }}
            >
              Remove area (contents stay)
            </button>
          </div>
        </div>
      );
    }
    if (node?.nodeType === 'note') {
      return (
        <div className={styles.inspector}>
          <h3>Map note</h3>
          <p className="muted small">
            Lives only on this map (not in Notes & ideas). Double-click the note to write – the toolbar adds headings, bold, lists
            and checklists.
          </p>
          <TextField label="Title" value={node.title} onChange={(v) => editNode(map.id, node.id, { title: v }, `${node.id}.title`)} />
          <ColorPicker value={node.color} allowDefault={false} onChange={(c) => editNode(map.id, node.id, { color: c })} />
          <SizeReset map={map} node={node} />
          <div>
            <button
              className="btn danger small"
              onClick={() => {
                removeNodes(map.id, new Set([node.id]));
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
      <TextField label="Map name" value={map.name} onChange={(v) => editMap(map.id, (m) => void (m.name = v), `${map.id}.name`)} />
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
          <li>Drag from the small dot on an object to another one to describe their relation.</li>
          <li>“+ Area” adds a colored region; things inside move with it.</li>
          <li>Switch a card to a “Zone” and drag objects into it – they become “part of” it.</li>
          <li>Shift + drag selects several items to align them.</li>
          <li>Delete removes the selected items from the map (they stay in the project).</li>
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

function LineLookEditor({
  direction,
  lineStyle,
  color,
  onChange,
}: {
  direction: LineDirection;
  lineStyle: LineStyle;
  color: MapColor | null;
  onChange: (patch: { direction?: LineDirection; lineStyle?: LineStyle; color?: MapColor | null }) => void;
}) {
  const directions: { value: LineDirection; label: string }[] = [
    { value: 'forward', label: '→' },
    { value: 'both', label: '↔' },
    { value: 'none', label: '—' },
  ];
  const lineStyles: { value: LineStyle; label: string }[] = [
    { value: 'straight', label: 'Straight' },
    { value: 'orthogonal', label: 'Right-angled' },
    { value: 'curved', label: 'Curved' },
  ];
  return (
    <>
      <div className="field">
        <span className="label">Arrow</span>
        <div className={styles.segmented}>
          {directions.map((d) => (
            <button key={d.value} className={direction === d.value ? styles.segmentActive : ''} onClick={() => onChange({ direction: d.value })}>
              {d.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Line</span>
        <div className={styles.segmented}>
          {lineStyles.map((s) => (
            <button key={s.value} className={lineStyle === s.value ? styles.segmentActive : ''} onClick={() => onChange({ lineStyle: s.value })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <ColorPicker label="Line color" value={color} onChange={(c) => onChange({ color: c })} />
    </>
  );
}

function RelationPanel({ relation, onDeleted }: { relation: Relation; onDeleted: () => void }) {
  const project = useProject();
  const maps = project.maps.filter(
    (m) => m.nodes.some((n) => n.ref?.id === relation.from.id) && m.nodes.some((n) => n.ref?.id === relation.to.id),
  ).length;
  const partOf = relation.type === 'partOf';
  return (
    <div className={styles.inspector}>
      <h3>{partOf ? 'Part of' : 'Relation'}</h3>
      <div className={styles.relationEnds}>
        <Link to={refPath(project.id, relation.from)}>{entityName(project, relation.from)}</Link>
        <span className="muted">→</span>
        <Link to={refPath(project.id, relation.to)}>{entityName(project, relation.to)}</Link>
      </div>
      {partOf && (
        <p className="muted small">
          Created by putting the object into a zone card. On maps where the zone is shown as a zone, it is drawn as nesting instead
          of a line.
        </p>
      )}
      {!partOf && (
        <TextField
          label="Label"
          value={relation.label}
          placeholder="e.g. betrayed"
          hint="Read it as a sentence: “A label B”."
          onChange={(v) => editRelation(relation.id, { label: v }, `${relation.id}.label`)}
        />
      )}
      <TextArea
        label="Description"
        value={relation.description}
        rows={7}
        placeholder="How did it start? How does it show in the game? Does it change during the story – and when? What does the player know about it?"
        onChange={(v) => editRelation(relation.id, { description: v }, `${relation.id}.description`)}
      />
      <LineLookEditor
        direction={relation.direction}
        lineStyle={relation.lineStyle}
        color={relation.color}
        onChange={(p) => editRelation(relation.id, p)}
      />
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {!partOf && (
          <button className="btn small" onClick={() => editRelation(relation.id, { from: relation.to, to: relation.from })}>
            ⇄ Swap direction
          </button>
        )}
        <button
          className="btn danger small"
          onClick={() => {
            useProjectStore.getState().update((d) => void (d.relations = d.relations.filter((r) => r.id !== relation.id)));
            onDeleted();
          }}
        >
          Delete {partOf ? 'link' : 'relation'}
        </button>
      </div>
      <p className="muted small">
        Stored in the project – shows on {maps} {maps === 1 ? 'map' : 'maps'} and in “Used in” of both objects.
      </p>
    </div>
  );
}

function SizeReset({ map, node }: { map: MindMap; node: MapNode }) {
  if (node.width === null && node.height === null) return null;
  return (
    <div>
      <button className="btn small ghost" onClick={() => editNode(map.id, node.id, { width: null, height: null })}>
        Reset size
      </button>
    </div>
  );
}

function EntityNodePanel({
  map,
  node,
  entityRef,
  onSelect,
  sizeStore,
  onNotify,
}: {
  map: MindMap;
  node: MapNode;
  entityRef: EntityRef;
  onSelect: (s: MapSelection) => void;
  sizeStore: Map<string, Size>;
  onNotify: (message: string) => void;
}) {
  const project = useProject();
  const navigate = useNavigate();
  const sizes = (id: string) => sizeStore.get(id);
  const entity = findEntity(project, entityRef) as { name: string; description?: string } | undefined;
  const onMap = new Set(map.nodes.map((n) => n.ref?.id).filter(Boolean));
  const related = project.relations
    .filter((r) => r.type === 'normal' && (r.from.id === entityRef.id || r.to.id === entityRef.id))
    .map((r) => ({ relation: r, other: r.from.id === entityRef.id ? r.to : r.from, outgoing: r.from.id === entityRef.id }));
  const partOf = project.relations.filter((r) => r.type === 'partOf' && r.from.id === entityRef.id);
  const contains = project.relations.filter((r) => r.type === 'partOf' && r.to.id === entityRef.id);
  const missing = [...related.map((x) => x.other), ...contains.map((r) => r.from)].filter((ref) => !onMap.has(ref.id));

  const notify = (changes: ReturnType<typeof editMapLayout>) => {
    const message = describePartOfChanges(useProjectStore.getState().project!, changes);
    if (message) onNotify(message);
  };

  const setDisplay = (display: MapNode['display']) => {
    notify(
      editMapLayout(
        map.id,
        (m) => {
          const target = m.nodes.find((n) => n.id === node.id);
          if (!target) return;
          target.display = display;
          if (display === 'zone' && target.width === null) {
            target.width = ZONE_DEFAULT_SIZE.width;
            target.height = ZONE_DEFAULT_SIZE.height;
          }
          if (display === 'card') {
            target.width = null;
            target.height = null;
          }
        },
        sizes,
      ),
    );
  };

  // Chybějící příbuzné objekty: obsah zóny dovnitř, ostatní kolem karty.
  const addMissing = () => {
    const unique = [...new Map(missing.map((ref) => [ref.id, ref])).values()];
    const containsIds = new Set(contains.map((r) => r.from.id));
    notify(
      editMapLayout(
        map.id,
        (m) => {
          unique.forEach((ref, i) => {
            let position: { x: number; y: number };
            if (node.display === 'zone' && containsIds.has(ref.id)) {
              const width = node.width ?? ZONE_DEFAULT_SIZE.width;
              const perRow = Math.max(1, Math.floor((width - 20) / 180));
              position = { x: node.x + 20 + (i % perRow) * 180, y: node.y + 70 + Math.floor(i / perRow) * 90 };
            } else {
              const angle = (i / unique.length) * Math.PI * 2;
              position = { x: node.x + Math.cos(angle) * 300, y: node.y + Math.sin(angle) * 200 };
            }
            m.nodes.push(createMapNode('entity', position, ref));
          });
        },
        sizes,
      ),
    );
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
            removeNodes(map.id, new Set([node.id]));
            onSelect(null);
          }}
        >
          Remove from map
        </button>
      </div>

      <div className="field">
        <span className="label">Show as</span>
        <div className={styles.segmented}>
          <button className={node.display === 'card' ? styles.segmentActive : ''} onClick={() => setDisplay('card')}>
            Card
          </button>
          <button className={node.display === 'zone' ? styles.segmentActive : ''} onClick={() => setDisplay('zone')}>
            Zone
          </button>
        </div>
        <span className="hint">
          {node.display === 'zone'
            ? 'Objects dragged inside become “part of” it (saved in the project).'
            : 'A zone is a big card other objects can be put into, e.g. buildings of a town.'}
        </span>
      </div>
      <ColorPicker value={node.color} onChange={(c) => editNode(map.id, node.id, { color: c })} />
      {node.display === 'card' && <SizeReset map={map} node={node} />}

      {(partOf.length > 0 || contains.length > 0) && (
        <div className="field">
          <span className="label">Structure</span>
          <ul className={styles.relationList}>
            {partOf.map((r) => (
              <li key={r.id}>
                Part of <strong>{entityName(project, r.to)}</strong>
                {!onMap.has(r.to.id) && <span className="muted small"> (not on map)</span>}
              </li>
            ))}
            {contains.map((r) => (
              <li key={r.id}>
                Contains <strong>{entityName(project, r.from)}</strong>
                {!onMap.has(r.from.id) && <span className="muted small"> (not on map)</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="field">
        <span className="label">Relations ({related.length})</span>
        {related.length === 0 && <span className="muted small">None yet – drag from its dot to another object.</span>}
        <ul className={styles.relationList}>
          {related.map(({ relation, other, outgoing }) => (
            <li key={relation.id}>
              <button
                className={styles.linkButton}
                onClick={() => onSelect({ type: 'edge', id: `rel:${relation.id}` })}
                disabled={!onMap.has(other.id)}
              >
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

function MultiPanel({
  map,
  ids,
  sizeStore,
  onSelect,
}: {
  map: MindMap;
  ids: string[];
  sizeStore: Map<string, Size>;
  onSelect: (s: MapSelection) => void;
}) {
  const nodes = map.nodes.filter((n) => ids.includes(n.id));
  const apply = (positions: Map<string, { x: number; y: number }>) =>
    editMap(map.id, (m) => {
      for (const n of m.nodes) {
        const p = positions.get(n.id);
        if (p) Object.assign(n, p);
      }
    });
  const rects = nodes.map((n) => rectOf(n, sizeStore));
  const alignButtons: { mode: AlignMode; label: string }[] = [
    { mode: 'left', label: 'Left' },
    { mode: 'center', label: 'Center' },
    { mode: 'right', label: 'Right' },
    { mode: 'top', label: 'Top' },
    { mode: 'middle', label: 'Middle' },
    { mode: 'bottom', label: 'Bottom' },
  ];

  return (
    <div className={styles.inspector}>
      <h3>{nodes.length} items selected</h3>
      <div className="field">
        <span className="label">Align</span>
        <div className={styles.buttonGrid}>
          {alignButtons.map((b) => (
            <button key={b.mode} className="btn small" onClick={() => apply(alignNodes(rects, b.mode))}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Distribute evenly</span>
        <div className="row">
          <button className="btn small" disabled={nodes.length < 3} onClick={() => apply(distributeNodes(rects, 'horizontal'))}>
            Horizontally
          </button>
          <button className="btn small" disabled={nodes.length < 3} onClick={() => apply(distributeNodes(rects, 'vertical'))}>
            Vertically
          </button>
        </div>
      </div>
      <ColorPicker
        label="Color for all"
        value={null}
        onChange={(c) =>
          editMap(map.id, (m) => {
            for (const n of m.nodes) {
              if (!ids.includes(n.id)) continue;
              // Poznámky a oblasti nemají "výchozí" barvu podle druhu – tam nastavíme jen konkrétní barvu.
              if (c !== null || n.nodeType === 'entity') n.color = c;
            }
          })
        }
      />
      <div>
        <button
          className="btn danger small"
          onClick={() => {
            removeNodes(map.id, new Set(ids));
            onSelect(null);
          }}
        >
          Remove from map
        </button>
      </div>
    </div>
  );
}
