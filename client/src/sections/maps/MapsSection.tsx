// Myšlenkové mapy: vlevo seznam map a paleta objektů, uprostřed plátno, vpravo vlastnosti.
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  KIND_LABELS,
  createMindMap,
  createRelation,
  entityName,
  listEntities,
  newId,
  type EntityKind,
  type EntityRef,
  type MindMap,
} from '../../../../shared/src/index.ts';
import { TextArea } from '../../components/Fields.tsx';
import { KindDot } from '../../components/KindBadge.tsx';
import { Modal } from '../../components/Modal.tsx';
import { sectionPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import { CANVAS_ID, MapCanvas, REF_MIME, editMap, type MapSelection } from './MapCanvas.tsx';
import { MapInspector, RelationSuggestions } from './MapInspector.tsx';
import styles from './maps.module.scss';

// Trasy se na mapě kreslí jako čáry mezi místy, ne jako uzly.
const PALETTE_KINDS: EntityKind[] = ['character', 'enemyType', 'faction', 'place', 'item', 'area', 'level', 'scene', 'event', 'idea'];

export function MapsSection() {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const map = project.maps.find((m) => m.id === itemId) ?? (itemId ? undefined : project.maps[0]);

  // Bez id v adrese otevřeme první mapu.
  useEffect(() => {
    if (!itemId && project.maps[0]) navigate(sectionPath(project.id, 'maps', project.maps[0].id), { replace: true });
  }, [itemId, project.maps, project.id, navigate]);

  const addMap = () => {
    const m = createMindMap(`Map ${project.maps.length + 1}`);
    useProjectStore.getState().update((d) => void d.maps.push(m));
    navigate(sectionPath(project.id, 'maps', m.id));
  };

  if (!map) {
    return (
      <div className={styles.emptyPage}>
        <h1>Mind maps</h1>
        <p className="muted">
          A mind map shows how things in your story are connected – who is related to whom, who belongs where. Put objects on a
          canvas and connect them with described relations.
        </p>
        <div>
          <button className="btn primary" onClick={addMap}>
            + Create first map
          </button>
        </div>
      </div>
    );
  }

  return (
    <ReactFlowProvider key={map.id}>
      <MapWorkspace map={map} onAddMap={addMap} />
    </ReactFlowProvider>
  );
}

interface PendingRelation {
  from: EntityRef;
  to: EntityRef;
}

function MapWorkspace({ map, onAddMap }: { map: MindMap; onAddMap: () => void }) {
  const project = useProject();
  const navigate = useNavigate();
  const { screenToFlowPosition } = useReactFlow();
  const [selection, setSelection] = useState<MapSelection>(null);
  const [pending, setPending] = useState<PendingRelation | null>(null);
  const onSelect = useCallback((s: MapSelection) => setSelection(s), []);

  const onMap = new Set(map.nodes.map((n) => n.ref?.id).filter(Boolean));

  const addEntity = (ref: EntityRef, position?: { x: number; y: number }) => {
    const existing = map.nodes.find((n) => n.ref?.id === ref.id);
    if (existing) {
      setSelection({ type: 'node', id: existing.id });
      return;
    }
    const at = position ?? centerOfCanvas();
    const id = newId();
    editMap(map.id, (m) => void m.nodes.push({ id, ref, text: '', x: at.x, y: at.y }));
    setSelection({ type: 'node', id });
  };

  // Střed viditelné části plátna (s malým rozptylem, ať se nové uzly nepřekrývají).
  const centerOfCanvas = () => {
    const rect = document.getElementById(CANVAS_ID)?.getBoundingClientRect();
    const jitter = () => Math.round((Math.random() - 0.5) * 80);
    if (!rect) return { x: jitter(), y: jitter() };
    const p = screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    return { x: Math.round(p.x - 70 + jitter()), y: Math.round(p.y - 25 + jitter()) };
  };

  const addNote = () => {
    const at = centerOfCanvas();
    const id = newId();
    editMap(map.id, (m) => void m.nodes.push({ id, ref: null, text: '', x: at.x, y: at.y }));
    setSelection({ type: 'node', id });
  };

  const onConnectNodes = (sourceId: string, targetId: string) => {
    const source = map.nodes.find((n) => n.id === sourceId);
    const target = map.nodes.find((n) => n.id === targetId);
    if (!source || !target) return;
    if (source.ref && target.ref) {
      setPending({ from: source.ref, to: target.ref });
      return;
    }
    // Spojnice s volnou poznámkou – jen lokálně na této mapě.
    const id = newId();
    editMap(map.id, (m) => void m.links.push({ id, sourceNodeId: sourceId, targetNodeId: targetId, label: '' }));
    setSelection({ type: 'edge', id: `link:${id}` });
  };

  const deleteMap = () => {
    if (!window.confirm(`Delete the map “${map.name}”? Objects and relations stay in the project.`)) return;
    useProjectStore.getState().update((d) => void (d.maps = d.maps.filter((m) => m.id !== map.id)));
    navigate(sectionPath(project.id, 'maps'));
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.left}>
        <div className={styles.leftHead}>
          <select
            className="select"
            value={map.id}
            onChange={(e) => navigate(sectionPath(project.id, 'maps', e.target.value))}
          >
            {project.maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name || '(unnamed map)'}
              </option>
            ))}
          </select>
          <button className="btn small" onClick={onAddMap} title="New map">
            + Map
          </button>
        </div>
        <Palette onMap={onMap} onAdd={(ref) => addEntity(ref)} onAddNote={addNote} />
      </aside>
      <MapCanvas
        map={map}
        selection={selection}
        onSelect={onSelect}
        onConnectNodes={onConnectNodes}
        onDropEntity={(ref, position) => addEntity(ref, position)}
      />
      <aside className={styles.right}>
        <MapInspector map={map} selection={selection} onSelect={onSelect} onDeleteMap={deleteMap} />
      </aside>
      <RelationSuggestions />
      {pending && (
        <NewRelationDialog
          pending={pending}
          onClose={() => setPending(null)}
          onCreate={(label, description) => {
            const relation = createRelation(pending.from, pending.to, label.trim(), description);
            useProjectStore.getState().update((d) => void d.relations.push(relation));
            setPending(null);
            setSelection({ type: 'edge', id: `rel:${relation.id}` });
          }}
        />
      )}
    </div>
  );
}

function Palette({ onMap, onAdd, onAddNote }: { onMap: Set<string | undefined>; onAdd: (ref: EntityRef) => void; onAddNote: () => void }) {
  const project = useProject();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  return (
    <div className={styles.palette}>
      <div className="row">
        <input className="input" style={{ height: 30 }} placeholder="Find object…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn small" onClick={onAddNote} title="Add a free note to the map">
          + Note
        </button>
      </div>
      <div className={styles.paletteList}>
        {PALETTE_KINDS.map((kind) => {
          const entities = listEntities(project, kind).filter((e) => !q || e.name.toLowerCase().includes(q));
          if (entities.length === 0) return null;
          return (
            <div key={kind} className={styles.paletteGroup}>
              <span className={styles.paletteKind}>{KIND_LABELS[kind].plural}</span>
              {entities.map((e) => {
                const ref: EntityRef = { kind, id: e.id };
                const placed = onMap.has(e.id);
                return (
                  <button
                    key={e.id}
                    className={`${styles.paletteItem} ${placed ? styles.placed : ''}`}
                    draggable
                    onDragStart={(ev) => {
                      ev.dataTransfer.setData(REF_MIME, JSON.stringify(ref));
                      ev.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onAdd(ref)}
                    title={placed ? 'Already on the map – click to select it' : 'Drag onto the map, or click to add'}
                  >
                    <KindDot kind={kind} />
                    <span>{e.name || '(unnamed)'}</span>
                    {placed && <span className={styles.placedMark}>✓</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
        {project.characters.length + project.places.length + project.items.length === 0 && (
          <p className="muted small">Create characters, places or items first – they will appear here.</p>
        )}
      </div>
    </div>
  );
}

function NewRelationDialog({
  pending,
  onClose,
  onCreate,
}: {
  pending: PendingRelation;
  onClose: () => void;
  onCreate: (label: string, description: string) => void;
}) {
  const project = useProject();
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [from, setFrom] = useState(pending.from);
  const [to, setTo] = useState(pending.to);
  const existing = project.relations.filter(
    (r) => (r.from.id === from.id && r.to.id === to.id) || (r.from.id === to.id && r.to.id === from.id),
  );

  return (
    <Modal
      title="New relation"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => onCreate(label, description)}>
            Create relation
          </button>
        </>
      }
    >
      <div className="stack">
        <div className={styles.relationSentence}>
          <strong>{entityName(project, from)}</strong>
          <input
            className="input"
            list="relation-suggestions"
            autoFocus
            placeholder="e.g. betrayed"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onCreate(label, description)}
          />
          <strong>{entityName(project, to)}</strong>
          <button
            className="btn ghost small"
            title="Swap direction"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
          >
            ⇄
          </button>
        </div>
        <TextArea
          label="Description (optional)"
          rows={5}
          value={description}
          placeholder="How did it start? How does it show in the game? Does it change during the story?"
          onChange={setDescription}
        />
        {existing.length > 0 && (
          <p className="muted small">
            Already related as: {existing.map((r) => `“${r.label || 'related'}”`).join(', ')}. You can add another relation anyway.
          </p>
        )}
      </div>
    </Modal>
  );
}
