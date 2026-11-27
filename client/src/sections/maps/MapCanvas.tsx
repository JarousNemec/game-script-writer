// Plátno myšlenkové mapy (React Flow). Polohy a vzhled uzlů žijí v mapě; hrany se odvozují:
// vztahy z dat projektu, trasy mezi místy a spojnice v mapě (s poznámkami a oblastmi).
// Oblasti a zónové karty jsou kontejnery: při tažení s sebou berou obsah a zóny z vnoření
// odvozují vazby "part of" (viz shared/src/mapLayout.ts).
import {
  Background,
  ConnectionMode,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  applyNodeChanges,
  useReactFlow,
  type EdgeMarker,
  type NodeChange,
  type OnConnectEnd,
  type ResizeParams,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  depthOf,
  descendants,
  entityName,
  findEntity,
  isContainer,
  nestedPartOfIds,
  parentsOf,
  reconcilePartOf,
  type EntityRef,
  type MapNode,
  type MindMap,
  type PartOfChange,
  type Project,
  type Size,
  type SizeLookup,
} from '../../../../shared/src/index.ts';
import { assetUrl } from '../../api.ts';
import { DEFAULT_LINE, lineColor } from '../../lib/mapColors.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import { edgeTypes, nodeTypes, type MapEdgeData, type MapFlowEdge, type MapFlowNode } from './mapElements.tsx';
import styles from './maps.module.scss';

export const REF_MIME = 'application/x-gsw-ref';
export const CANVAS_ID = 'mind-map-canvas';

export type MapSelection =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | { type: 'multi'; ids: string[] }
  | null;

export function selectedNodeIds(selection: MapSelection): string[] {
  if (!selection) return [];
  if (selection.type === 'node') return [selection.id];
  if (selection.type === 'multi') return selection.ids;
  return [];
}

export function editMap(mapId: string, recipe: (map: MindMap) => void, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const map = draft.maps.find((m) => m.id === mapId);
    if (map) recipe(map);
  }, mergeKey);
}

// Změna rozložení mapy + srovnání vazeb "part of" v jednom kroku historie (jedno Undo vrátí obojí).
export interface PartOfChanges {
  added: PartOfChange[];
  removed: PartOfChange[];
}

export function editMapLayout(mapId: string, recipe: (map: MindMap) => void, sizes: SizeLookup): PartOfChanges {
  const changes: PartOfChanges = { added: [], removed: [] };
  useProjectStore.getState().update((draft) => {
    const map = draft.maps.find((m) => m.id === mapId);
    if (!map) return;
    recipe(map);
    const result = reconcilePartOf(draft, mapId, sizes);
    draft.relations = result.project.relations;
    changes.added = result.added;
    changes.removed = result.removed;
  });
  return changes;
}

// Text oznámení o změněných vazbách "part of".
export function describePartOfChanges(project: Project, { added, removed }: PartOfChanges): string | null {
  const parts = [
    ...added.map((c) => `${entityName(project, c.child)} is now part of ${entityName(project, c.parent)}`),
    ...removed.map((c) => `${entityName(project, c.child)} is no longer part of ${entityName(project, c.parent)}`),
  ];
  if (parts.length === 0) return null;
  return parts.length > 2 ? `${parts.slice(0, 2).join(' · ')} · +${parts.length - 2} more` : parts.join(' · ');
}

function subtitleOf(project: Project, ref: EntityRef): string {
  if (ref.kind === 'character') {
    const role = project.characters.find((c) => c.id === ref.id)?.role;
    return role && role !== 'other' ? role : '';
  }
  return '';
}

interface BuildContext {
  project: Project;
  map: MindMap;
  sizes: SizeLookup;
  onResizeEnd: (nodeId: string, params: ResizeParams) => void;
}

function buildNodes({ project, map, sizes, onResizeEnd }: BuildContext): MapFlowNode[] {
  const parents = parentsOf(map, sizes);
  const childCount = (id: string) => [...parents.values()].filter((p) => p === id).length;
  const nodes: MapFlowNode[] = [];

  for (const node of map.nodes) {
    const depth = depthOf(parents, node.id);
    // Kontejnery pod kartami, vnořené kontejnery nad rodičem; hrany (zIndex 500) mezi nimi.
    const zIndex = isContainer(node) ? depth * 10 : 1000 + depth;
    const base = {
      id: node.id,
      position: { x: node.x, y: node.y },
      zIndex,
      ...(node.width ? { width: node.width } : {}),
      ...(node.height ? { height: node.height } : {}),
    };
    const resize = (params: ResizeParams) => onResizeEnd(node.id, params);

    if (node.nodeType === 'note') {
      nodes.push({
        ...base,
        type: 'note',
        data: {
          title: node.title,
          text: node.text,
          color: node.color,
          onResizeEnd: resize,
          onChange: (patch) =>
            editMap(
              map.id,
              (m) => {
                const target = m.nodes.find((n) => n.id === node.id);
                if (target) Object.assign(target, patch);
              },
              `${node.id}.${Object.keys(patch).join()}`,
            ),
        },
      });
      continue;
    }
    if (node.nodeType === 'boundary') {
      nodes.push({
        ...base,
        type: 'boundary',
        data: {
          title: node.title,
          color: node.color,
          childCount: childCount(node.id),
          onResizeEnd: resize,
          onTitleChange: (title) =>
            editMap(
              map.id,
              (m) => {
                const target = m.nodes.find((n) => n.id === node.id);
                if (target) target.title = title;
              },
              `${node.id}.title`,
            ),
        },
      });
      continue;
    }
    if (!node.ref) continue;
    const entity = findEntity(project, node.ref) as { name: string; imageAssetId?: string | null } | undefined;
    if (!entity) continue;
    const asset = entity.imageAssetId ? project.assets.find((a) => a.id === entity.imageAssetId) : undefined;
    nodes.push({
      ...base,
      type: 'entity',
      data: {
        kind: node.ref.kind,
        name: entity.name,
        subtitle: subtitleOf(project, node.ref),
        imageUrl: asset && asset.mime.startsWith('image/') ? assetUrl(project.id, asset) : null,
        display: node.display,
        color: node.color,
        childCount: node.display === 'zone' ? childCount(node.id) : 0,
        onResizeEnd: resize,
      },
    });
  }
  return nodes;
}

function marker(color: string): EdgeMarker {
  return { type: MarkerType.ArrowClosed, width: 18, height: 18, color };
}

function buildEdges(
  project: Project,
  map: MindMap,
  sizes: SizeLookup,
  selectedEdgeId: string | null,
  onSelect: (id: string) => void,
): MapFlowEdge[] {
  const nodeOf = new Map<string, string>();
  for (const node of map.nodes) if (node.ref) nodeOf.set(node.ref.id, node.id);
  const hiddenPartOf = nestedPartOfIds(project, map, sizes);

  type Raw = Omit<MapEdgeData, 'offset' | 'onSelect' | 'showLabel'> & { id: string; source: string; target: string };
  const raw: Raw[] = [];
  for (const r of project.relations) {
    if (hiddenPartOf.has(r.id)) continue;
    const source = nodeOf.get(r.from.id);
    const target = nodeOf.get(r.to.id);
    if (!source || !target || source === target) continue;
    raw.push({
      id: `rel:${r.id}`,
      source,
      target,
      variant: r.type === 'partOf' ? 'partOf' : 'relation',
      label: r.label,
      lineStyle: r.lineStyle,
      direction: r.direction,
      color: r.color,
    });
  }
  for (const route of project.routes) {
    const source = route.fromPlaceId ? nodeOf.get(route.fromPlaceId) : undefined;
    const target = route.toPlaceId ? nodeOf.get(route.toPlaceId) : undefined;
    if (source && target && source !== target) {
      raw.push({ id: `route:${route.id}`, source, target, variant: 'route', label: route.name, lineStyle: 'straight', direction: 'none', color: null });
    }
  }
  const nodeIds = new Set(map.nodes.map((n) => n.id));
  for (const link of map.links) {
    if (nodeIds.has(link.sourceNodeId) && nodeIds.has(link.targetNodeId)) {
      raw.push({
        id: `link:${link.id}`,
        source: link.sourceNodeId,
        target: link.targetNodeId,
        variant: 'link',
        label: link.label,
        lineStyle: link.lineStyle,
        direction: link.direction,
        color: link.color,
      });
    }
  }

  // Souběžné hrany mezi stejnou dvojicí uzlů rozložíme do oblouků.
  const groups = new Map<string, Raw[]>();
  for (const e of raw) {
    const key = [e.source, e.target].sort().join('|');
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const offsets = new Map<string, number>();
  for (const group of groups.values()) {
    group.forEach((e, i) => {
      // Kolmice závisí na orientaci hrany, proto ji pro opačné hrany otočíme.
      const flip = e.source > e.target ? -1 : 1;
      offsets.set(e.id, (i - (group.length - 1) / 2) * 40 * flip);
    });
  }

  return raw.map((e) => {
    const selected = e.id === selectedEdgeId;
    const color = selected ? '#c8692c' : e.color ? lineColor(e.color) : DEFAULT_LINE;
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'floating',
      selected,
      deletable: false,
      zIndex: 500,
      markerEnd: e.direction !== 'none' ? marker(color) : undefined,
      markerStart: e.direction === 'both' ? marker(color) : undefined,
      data: {
        ...e,
        showLabel: map.settings.showEdgeLabels || selected,
        offset: offsets.get(e.id) ?? 0,
        onSelect: () => onSelect(e.id),
      },
    };
  });
}

function nodeIdAtPoint(event: MouseEvent | TouchEvent): string | null {
  const point = 'changedTouches' in event ? event.changedTouches[0] : event;
  if (!point) return null;
  const element = document.elementFromPoint(point.clientX, point.clientY);
  return element?.closest<HTMLElement>('.react-flow__node')?.dataset.id ?? null;
}

interface MapCanvasProps {
  map: MindMap;
  selection: MapSelection;
  onSelect: (selection: MapSelection) => void;
  onConnectNodes: (sourceNodeId: string, targetNodeId: string) => void;
  onDropEntity: (ref: EntityRef, position: { x: number; y: number }) => void;
  // Změřené rozměry uzlů sdílí plátno s inspektorem (zarovnání, zóny).
  sizeStore: Map<string, Size>;
  onNotify: (message: string) => void;
}

interface DragState {
  anchorId: string;
  anchorStart: { x: number; y: number };
  children: Map<string, { x: number; y: number }>;
}

export function MapCanvas({ map, selection, onSelect, onConnectNodes, onDropEntity, sizeStore, onNotify }: MapCanvasProps) {
  const project = useProject();
  const { screenToFlowPosition } = useReactFlow();
  const sizes: SizeLookup = (id) => sizeStore.get(id);
  const [measureTick, setMeasureTick] = useState(0);

  const onResizeEnd = (nodeId: string, params: ResizeParams) => {
    const changes = editMapLayout(
      map.id,
      (m) => {
        const target = m.nodes.find((n) => n.id === nodeId);
        if (!target) return;
        target.x = Math.round(params.x);
        target.y = Math.round(params.y);
        target.width = Math.round(params.width);
        target.height = Math.round(params.height);
      },
      sizes,
    );
    const message = describePartOfChanges(useProjectStore.getState().project!, changes);
    if (message) onNotify(message);
  };

  const built = useMemo(
    () => buildNodes({ project, map, sizes, onResizeEnd }),
    // measureTick: po změření uzlů přepočítat vnoření (rozměry karet nejsou v datech).
    [project, map, measureTick],
  );
  const [nodes, setNodes] = useState<MapFlowNode[]>(built);
  const selectedIds = useMemo(() => new Set(selectedNodeIds(selection)), [selection]);
  const selectedEdgeId = selection?.type === 'edge' ? selection.id : null;
  const drag = useRef<DragState | null>(null);

  // Při změně dat převezmeme nové uzly, ale zachováme změřené rozměry (jinak by React Flow
  // uzly na chvíli skryl a znovu měřil).
  useEffect(() => {
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return built.map((n) => {
        const old = prevById.get(n.id);
        return { ...n, measured: old?.measured, selected: selectedIds.has(n.id) } as MapFlowNode;
      });
    });
  }, [built, selectedIds]);

  const edges = useMemo(
    () => buildEdges(project, map, sizes, selectedEdgeId, (id) => onSelect({ type: 'edge', id })),
    [project, map, selectedEdgeId, onSelect, measureTick],
  );

  const onNodesChange = (changes: NodeChange<MapFlowNode>[]) => {
    // Výběr přebíráme jen z uživatelských změn (klik, Ctrl+klik, výběr tažením). React Flow hlásí
    // výběr i přes onSelectionChange, ale o jedno překreslení opožděně – porovnávání s naším stavem
    // pak výběr přehazovalo tam a zpět do nekonečna.
    if (changes.some((c) => c.type === 'select')) {
      const ids = applyNodeChanges(changes, nodes)
        .filter((n) => n.selected)
        .map((n) => n.id);
      // Prázdný výběr řeší klik do plochy (onPaneClick) – klik na hranu taky ruší výběr uzlů.
      if (ids.length === 1) onSelect({ type: 'node', id: ids[0]! });
      else if (ids.length > 1) onSelect({ type: 'multi', ids });
    }
    setNodes((ns) => {
      const next = applyNodeChanges(changes, ns);
      // Uložit změřené rozměry; když se změnily, přepočítat vnoření.
      let changed = false;
      for (const n of next) {
        if (!n.measured?.width || !n.measured.height) continue;
        const old = sizeStore.get(n.id);
        if (!old || old.width !== n.measured.width || old.height !== n.measured.height) {
          sizeStore.set(n.id, { width: n.measured.width, height: n.measured.height });
          changed = true;
        }
      }
      if (changed) queueMicrotask(() => setMeasureTick((t) => t + 1));
      return next;
    });
  };

  const onNodeDragStart = (_: unknown, node: MapFlowNode, dragged: MapFlowNode[]) => {
    const draggedIds = new Set(dragged.map((d) => d.id));
    const children = new Map<string, { x: number; y: number }>();
    for (const d of dragged) {
      const source = map.nodes.find((n) => n.id === d.id);
      if (!source || !isContainer(source)) continue;
      for (const childId of descendants(map, d.id, sizes)) {
        const child = map.nodes.find((n) => n.id === childId);
        if (child && !draggedIds.has(childId)) children.set(childId, { x: child.x, y: child.y });
      }
    }
    drag.current = { anchorId: node.id, anchorStart: { ...node.position }, children };
  };

  const onNodeDrag = (_: unknown, node: MapFlowNode) => {
    const state = drag.current;
    if (!state || state.children.size === 0 || node.id !== state.anchorId) return;
    const dx = node.position.x - state.anchorStart.x;
    const dy = node.position.y - state.anchorStart.y;
    setNodes((ns) =>
      ns.map((n) => {
        const start = state.children.get(n.id);
        return start ? { ...n, position: { x: start.x + dx, y: start.y + dy } } : n;
      }),
    );
  };

  const onNodeDragStop = (_: unknown, node: MapFlowNode, dragged: MapFlowNode[]) => {
    const state = drag.current;
    drag.current = null;
    const dx = state ? node.position.x - state.anchorStart.x : 0;
    const dy = state ? node.position.y - state.anchorStart.y : 0;
    const changes = editMapLayout(
      map.id,
      (m) => {
        for (const d of dragged) {
          const target = m.nodes.find((n) => n.id === d.id);
          if (target) {
            target.x = Math.round(d.position.x);
            target.y = Math.round(d.position.y);
          }
        }
        for (const [childId, start] of state?.children ?? []) {
          const target = m.nodes.find((n) => n.id === childId);
          if (target) {
            target.x = Math.round(start.x + dx);
            target.y = Math.round(start.y + dy);
          }
        }
      },
      sizes,
    );
    const message = describePartOfChanges(useProjectStore.getState().project!, changes);
    if (message) onNotify(message);
  };

  const onConnectEnd: OnConnectEnd = (event, state) => {
    const from = state.fromNode?.id;
    const to = state.toNode?.id ?? nodeIdAtPoint(event);
    if (from && to && from !== to) onConnectNodes(from, to);
  };

  const onDragOver = (e: DragEvent) => {
    if (e.dataTransfer.types.includes(REF_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const onDrop = (e: DragEvent) => {
    const raw = e.dataTransfer.getData(REF_MIME);
    if (!raw) return;
    e.preventDefault();
    const ref = JSON.parse(raw) as EntityRef;
    const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    onDropEntity(ref, { x: Math.round(position.x - 70), y: Math.round(position.y - 25) });
  };

  return (
    <div id={CANVAS_ID} className={styles.canvas} onDragOver={onDragOver} onDrop={onDrop}>
      <ReactFlow<MapFlowNode, MapFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgeClick={(_, edge) => onSelect({ type: 'edge', id: edge.id })}
        onPaneClick={() => onSelect(null)}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onNodesDelete={(deleted) => {
          const ids = new Set(deleted.map((n) => n.id));
          editMap(map.id, (m) => {
            m.nodes = m.nodes.filter((n) => !ids.has(n.id));
            m.links = m.links.filter((l) => !ids.has(l.sourceNodeId) && !ids.has(l.targetNodeId));
          });
          onSelect(null);
        }}
        onConnectEnd={onConnectEnd}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={40}
        deleteKeyCode={['Delete', 'Backspace']}
        elevateNodesOnSelect={false}
        snapToGrid={map.settings.snapToGrid}
        snapGrid={[20, 20]}
        fitView
        fitViewOptions={{ padding: 0.3, maxZoom: 1.1 }}
        minZoom={0.1}
        maxZoom={2}
        // Absolutně v kontejneru – plátno má rozměr vždy, i když se rodič zrovna přepočítává.
        style={{ position: 'absolute', inset: 0 }}
      >
        <Background gap={20} size={map.settings.snapToGrid ? 1.6 : 1} color={map.settings.snapToGrid ? '#c3c9d2' : '#d5d9df'} />
        <Controls showInteractive={false} />
        {map.settings.showMinimap && (
          <MiniMap pannable zoomable nodeColor={(n) => (n.type === 'boundary' ? '#dbe4f3' : n.type === 'note' ? '#f5ebb5' : '#c9ced6')} />
        )}
      </ReactFlow>
    </div>
  );
}

// Rozměr uzlu pro výpočty mimo plátno (zarovnání v inspektoru).
export function rectOf(node: MapNode, sizeStore: Map<string, Size>) {
  return {
    id: node.id,
    x: node.x,
    y: node.y,
    width: node.width ?? sizeStore.get(node.id)?.width ?? 160,
    height: node.height ?? sizeStore.get(node.id)?.height ?? 64,
  };
}
