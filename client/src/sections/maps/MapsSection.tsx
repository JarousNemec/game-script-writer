// Myšlenkové mapy: vlevo seznam map a paleta objektů, uprostřed lišta a plátno, vpravo vlastnosti.
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  KIND_LABELS,
  createMapLink,
  createMapNode,
  createMindMap,
  createRelation,
  entityName,
  listEntities,
  type EntityKind,
  type EntityRef,
  type MapSettings,
  type MindMap,
  type Size,
} from '../../../../shared/src/index.ts';
import { TextArea } from '../../components/Fields.tsx';
import { KindDot } from '../../components/KindBadge.tsx';
import { Modal } from '../../components/Modal.tsx';
import { exportMapImage } from '../../lib/exportMap.ts';
import { sectionPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import {
  CANVAS_ID,
  MapCanvas,
  REF_MIME,
  describePartOfChanges,
  editMap,
  editMapLayout,
  type MapSelection,
} from './MapCanvas.tsx';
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
          canvas, group them into areas and zones, and connect them with described relations.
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
  const { screenToFlowPosition, getNodes } = useReactFlow();
  const [selection, setSelection] = useState<MapSelection>(null);
  const [pending, setPending] = useState<PendingRelation | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Změřené rozměry uzlů (karty mají automatickou velikost, v datech ji nemají).
  const sizeStore = useRef(new Map<string, Size>()).current;
  const sizes = (id: string) => sizeStore.get(id);
  const onSelect = useCallback((s: MapSelection) => setSelection(s), []);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const onMap = new Set(map.nodes.map((n) => n.ref?.id).filter(Boolean));

  // Střed viditelné části plátna (s malým rozptylem, ať se nové uzly nepřekrývají).
  const centerOfCanvas = (offset = { x: 70, y: 25 }) => {
    const rect = document.getElementById(CANVAS_ID)?.getBoundingClientRect();
    const jitter = () => Math.round((Math.random() - 0.5) * 80);
    if (!rect) return { x: jitter(), y: jitter() };
    const p = screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    return { x: Math.round(p.x - offset.x + jitter()), y: Math.round(p.y - offset.y + jitter()) };
  };

  const addEntity = (ref: EntityRef, position?: { x: number; y: number }) => {
    const existing = map.nodes.find((n) => n.ref?.id === ref.id);
    if (existing) {
      setSelection({ type: 'node', id: existing.id });
      return;
    }
    const node = createMapNode('entity', position ?? centerOfCanvas(), ref);
    // Vložení rovnou do zóny vytvoří vazbu "part of".
    const message = describePartOfChanges(
      project,
      editMapLayout(map.id, (m) => void m.nodes.push(node), sizes),
    );
    if (message) notify(message);
    setSelection({ type: 'node', id: node.id });
  };

  const addNote = () => {
    const node = createMapNode('note', centerOfCanvas({ x: 110, y: 60 }));
    editMap(map.id, (m) => void m.nodes.push(node));
    setSelection({ type: 'node', id: node.id });
  };

  const addBoundary = () => {
    const node = createMapNode('boundary', centerOfCanvas({ x: 210, y: 140 }));
    node.title = `Area ${map.nodes.filter((n) => n.nodeType === 'boundary').length + 1}`;
    editMap(map.id, (m) => void m.nodes.push(node));
    setSelection({ type: 'node', id: node.id });
  };

  const onConnectNodes = (sourceId: string, targetId: string) => {
    const source = map.nodes.find((n) => n.id === sourceId);
    const target = map.nodes.find((n) => n.id === targetId);
    if (!source || !target) return;
    if (source.ref && target.ref) {
      setPending({ from: source.ref, to: target.ref });
      return;
    }
    // Spojnice s poznámkou nebo oblastí – jen lokálně na této mapě.
    const link = createMapLink(sourceId, targetId);
    editMap(map.id, (m) => void m.links.push(link));
    setSelection({ type: 'edge', id: `link:${link.id}` });
  };

  const setSetting = (key: keyof MapSettings, value: boolean) => editMap(map.id, (m) => void (m.settings[key] = value));

  const exportImage = async (format: 'png' | 'svg') => {
    try {
      await exportMapImage(getNodes(), format, map.name);
    } catch (e) {
      notify(`Export failed: ${(e as Error).message}`);
    }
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
          <select className="select" value={map.id} onChange={(e) => navigate(sectionPath(project.id, 'maps', e.target.value))}>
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
        <Palette onMap={onMap} onAdd={(ref) => addEntity(ref)} />
      </aside>
      <div className={styles.center}>
        <div className={styles.toolbar}>
          <button className="btn small" onClick={addBoundary} title="A colored region to group things visually">
            + Area
          </button>
          <button className="btn small" onClick={addNote} title="A formatted note that lives only on this map">
            + Map note
          </button>
          <span className={styles.toolbarDivider} />
          <label className="checkbox small" title="Snap items to a 20 px grid">
            <input type="checkbox" checked={map.settings.snapToGrid} onChange={(e) => setSetting('snapToGrid', e.target.checked)} />
            Grid
          </label>
          <label className="checkbox small" title="Show the labels of lines">
            <input type="checkbox" checked={map.settings.showEdgeLabels} onChange={(e) => setSetting('showEdgeLabels', e.target.checked)} />
            Labels
          </label>
          <label className="checkbox small" title="Small overview of the whole map">
            <input type="checkbox" checked={map.settings.showMinimap} onChange={(e) => setSetting('showMinimap', e.target.checked)} />
            Minimap
          </label>
          <span style={{ flex: 1 }} />
          <span className="muted small">Export:</span>
          <button className="btn small ghost" onClick={() => void exportImage('png')} disabled={map.nodes.length === 0}>
            PNG
          </button>
          <button className="btn small ghost" onClick={() => void exportImage('svg')} disabled={map.nodes.length === 0}>
            SVG
          </button>
        </div>
        <MapCanvas
          map={map}
          selection={selection}
          onSelect={onSelect}
          onConnectNodes={onConnectNodes}
          onDropEntity={(ref, position) => addEntity(ref, position)}
          sizeStore={sizeStore}
          onNotify={notify}
        />
        {toast && <div className={styles.toast}>{toast} · Ctrl+Z to undo</div>}
      </div>
      <aside className={styles.right}>
        <MapInspector map={map} selection={selection} onSelect={onSelect} onDeleteMap={deleteMap} sizeStore={sizeStore} onNotify={notify} />
      </aside>
      <RelationSuggestions />
      {pending && (
        <NewRelationDialog
          pending={pending}
          onClose={() => setPending(null)}
          onCreate={(from, to, label, description) => {
            const relation = createRelation(from, to, label.trim(), description);
            useProjectStore.getState().update((d) => void d.relations.push(relation));
            setPending(null);
            setSelection({ type: 'edge', id: `rel:${relation.id}` });
          }}
        />
      )}
    </div>
  );
}

function Palette({ onMap, onAdd }: { onMap: Set<string | undefined>; onAdd: (ref: EntityRef) => void }) {
  const project = useProject();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  return (
    <div className={styles.palette}>
      <input className="input" style={{ height: 30 }} placeholder="Find object…" value={query} onChange={(e) => setQuery(e.target.value)} />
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
  onCreate: (from: EntityRef, to: EntityRef, label: string, description: string) => void;
}) {
  const project = useProject();
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [from, setFrom] = useState(pending.from);
  const [to, setTo] = useState(pending.to);
  const existing = project.relations.filter(
    (r) => (r.from.id === from.id && r.to.id === to.id) || (r.from.id === to.id && r.to.id === from.id),
  );
  const create = () => onCreate(from, to, label, description);

  return (
    <Modal
      title="New relation"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={create}>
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
            onKeyDown={(e) => e.key === 'Enter' && create()}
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
        <p className="muted small">Tip: for “is part of”, switch the bigger object to a Zone and drag the other one into it.</p>
      </div>
    </Modal>
  );
}
