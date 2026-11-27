// Plátno myšlenkové mapy (React Flow). Polohy uzlů žijí v mapě, hrany se odvozují:
// vztahy (relations) a trasy mezi místy z dat projektu + lokální spojnice s poznámkami.
import {
  Background,
  ConnectionMode,
  Controls,
  MarkerType,
  ReactFlow,
  applyNodeChanges,
  useReactFlow,
  type NodeChange,
  type OnConnectEnd,
} from '@xyflow/react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { findEntity, type EntityRef, type MindMap, type Project } from '../../../../shared/src/index.ts';
import { assetUrl } from '../../api.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import {
  edgeTypes,
  nodeTypes,
  type MapEdgeData,
  type MapFlowEdge,
  type MapFlowNode,
} from './mapElements.tsx';
import styles from './maps.module.scss';

export const REF_MIME = 'application/x-gsw-ref';
export const CANVAS_ID = 'mind-map-canvas';

export type MapSelection = { type: 'node'; id: string } | { type: 'edge'; id: string } | null;

export function editMap(mapId: string, recipe: (map: MindMap) => void, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const map = draft.maps.find((m) => m.id === mapId);
    if (map) recipe(map);
  }, mergeKey);
}

function subtitleOf(project: Project, ref: EntityRef): string {
  if (ref.kind === 'character') {
    const role = project.characters.find((c) => c.id === ref.id)?.role;
    return role && role !== 'other' ? role : '';
  }
  return '';
}

function buildNodes(project: Project, map: MindMap): MapFlowNode[] {
  const nodes: MapFlowNode[] = [];
  for (const node of map.nodes) {
    const position = { x: node.x, y: node.y };
    if (!node.ref) {
      nodes.push({
        id: node.id,
        type: 'note',
        position,
        data: {
          text: node.text,
          onTextChange: (text) =>
            editMap(map.id, (m) => {
              const target = m.nodes.find((n) => n.id === node.id);
              if (target) target.text = text;
            }, `${node.id}.text`),
        },
      });
      continue;
    }
    const entity = findEntity(project, node.ref) as ({ name: string; imageAssetId?: string | null } | undefined);
    if (!entity) continue;
    const asset = entity.imageAssetId ? project.assets.find((a) => a.id === entity.imageAssetId) : undefined;
    nodes.push({
      id: node.id,
      type: 'entity',
      position,
      data: {
        kind: node.ref.kind,
        name: entity.name,
        subtitle: subtitleOf(project, node.ref),
        imageUrl: asset && asset.mime.startsWith('image/') ? assetUrl(project.id, asset) : null,
      },
    });
  }
  return nodes;
}

function buildEdges(project: Project, map: MindMap, selectedEdgeId: string | null, onSelect: (id: string) => void): MapFlowEdge[] {
  const nodeOf = new Map<string, string>();
  for (const node of map.nodes) if (node.ref) nodeOf.set(node.ref.id, node.id);

  type Raw = { id: string; source: string; target: string; variant: MapEdgeData['variant']; label: string };
  const raw: Raw[] = [];
  for (const r of project.relations) {
    const source = nodeOf.get(r.from.id);
    const target = nodeOf.get(r.to.id);
    if (source && target && source !== target) raw.push({ id: `rel:${r.id}`, source, target, variant: 'relation', label: r.label });
  }
  for (const route of project.routes) {
    const source = route.fromPlaceId ? nodeOf.get(route.fromPlaceId) : undefined;
    const target = route.toPlaceId ? nodeOf.get(route.toPlaceId) : undefined;
    if (source && target && source !== target) raw.push({ id: `route:${route.id}`, source, target, variant: 'route', label: route.name });
  }
  const nodeIds = new Set(map.nodes.map((n) => n.id));
  for (const link of map.links) {
    if (nodeIds.has(link.sourceNodeId) && nodeIds.has(link.targetNodeId)) {
      raw.push({ id: `link:${link.id}`, source: link.sourceNodeId, target: link.targetNodeId, variant: 'link', label: link.label });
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
      // Směr kolmice závisí na orientaci hrany, proto ji pro "opačné" hrany otočíme.
      const flip = e.source > e.target ? -1 : 1;
      offsets.set(e.id, (i - (group.length - 1) / 2) * 40 * flip);
    });
  }

  return raw.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    type: 'floating',
    selected: e.id === selectedEdgeId,
    deletable: false,
    markerEnd: e.variant === 'relation' ? { type: MarkerType.ArrowClosed, width: 18, height: 18, color: '#8b94a3' } : undefined,
    data: { variant: e.variant, label: e.label, offset: offsets.get(e.id) ?? 0, onSelect: () => onSelect(e.id) },
  }));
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
}

export function MapCanvas({ map, selection, onSelect, onConnectNodes, onDropEntity }: MapCanvasProps) {
  const project = useProject();
  const { screenToFlowPosition } = useReactFlow();
  const built = useMemo(() => buildNodes(project, map), [project, map]);
  const [nodes, setNodes] = useState<MapFlowNode[]>(built);
  const selectedNodeId = selection?.type === 'node' ? selection.id : null;
  const selectedEdgeId = selection?.type === 'edge' ? selection.id : null;

  // Při změně dat převezmeme nové uzly, ale zachováme změřené rozměry (jinak by React Flow
  // uzly na chvíli skryl a znovu měřil).
  useEffect(() => {
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return built.map((n) => {
        const old = prevById.get(n.id);
        return { ...n, measured: old?.measured, selected: n.id === selectedNodeId } as MapFlowNode;
      });
    });
  }, [built, selectedNodeId]);

  const edges = useMemo(
    () => buildEdges(project, map, selectedEdgeId, (id) => onSelect({ type: 'edge', id })),
    [project, map, selectedEdgeId, onSelect],
  );

  const onNodesChange = (changes: NodeChange<MapFlowNode>[]) => setNodes((ns) => applyNodeChanges(changes, ns));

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
        onNodeClick={(_, node) => onSelect({ type: 'node', id: node.id })}
        onEdgeClick={(_, edge) => onSelect({ type: 'edge', id: edge.id })}
        onPaneClick={() => onSelect(null)}
        onNodeDragStop={(_, _node, dragged) =>
          editMap(map.id, (m) => {
            for (const d of dragged) {
              const target = m.nodes.find((n) => n.id === d.id);
              if (target) {
                target.x = Math.round(d.position.x);
                target.y = Math.round(d.position.y);
              }
            }
          })
        }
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
        fitView
        fitViewOptions={{ padding: 0.3, maxZoom: 1.1 }}
        minZoom={0.2}
        maxZoom={2}
      >
        <Background gap={20} size={1} color="#d5d9df" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
