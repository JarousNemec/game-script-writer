// Vlastní uzly a hrany myšlenkové mapy.
import {
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  NodeResizer,
  Position,
  getBezierPath,
  getSmoothStepPath,
  useInternalNode,
  type Edge,
  type EdgeProps,
  type InternalNode,
  type Node,
  type NodeProps,
  type ResizeParams,
} from '@xyflow/react';
import { useState } from 'react';
import {
  KIND_LABELS,
  type EntityKind,
  type LineDirection,
  type LineStyle,
  type MapColor,
} from '../../../../shared/src/index.ts';
import { MarkdownView } from '../../components/MarkdownView.tsx';
import { MAP_PALETTE, entityColor, lineColor } from '../../lib/mapColors.ts';
import styles from './maps.module.scss';
import { NoteEditor } from './NoteEditor.tsx';

type Resizable = {
  onResizeEnd: (params: ResizeParams) => void;
};

export type EntityNodeData = Resizable & {
  kind: EntityKind;
  name: string;
  subtitle: string;
  imageUrl: string | null;
  display: 'card' | 'zone';
  color: MapColor | null;
  childCount: number;
};

export type NoteNodeData = Resizable & {
  title: string;
  text: string;
  color: MapColor | null;
  onChange: (patch: { title?: string; text?: string }) => void;
};

export type BoundaryNodeData = Resizable & {
  title: string;
  color: MapColor | null;
  childCount: number;
  onTitleChange: (title: string) => void;
};

export type EntityFlowNode = Node<EntityNodeData, 'entity'>;
export type NoteFlowNode = Node<NoteNodeData, 'note'>;
export type BoundaryFlowNode = Node<BoundaryNodeData, 'boundary'>;
export type MapFlowNode = EntityFlowNode | NoteFlowNode | BoundaryFlowNode;

export type EdgeVariant = 'relation' | 'partOf' | 'route' | 'link';

export type MapEdgeData = {
  variant: EdgeVariant;
  label: string;
  showLabel: boolean;
  // Posun od přímky, když mezi dvěma uzly vede víc spojnic (jen rovné a zakřivené čáry).
  offset: number;
  lineStyle: LineStyle;
  direction: LineDirection;
  color: MapColor | null;
  onSelect: () => void;
};

export type MapFlowEdge = Edge<MapEdgeData, 'floating'>;

function Resizer({ selected, data, minWidth, minHeight }: { selected: boolean; data: Resizable; minWidth: number; minHeight: number }) {
  return (
    <NodeResizer
      isVisible={selected}
      minWidth={minWidth}
      minHeight={minHeight}
      onResizeEnd={(_, params) => data.onResizeEnd(params)}
      color="#c8692c"
      handleClassName={styles.resizeHandle}
    />
  );
}

const connectHandle = (
  <Handle type="source" position={Position.Right} className={styles.handle} title="Drag to another object to connect" />
);

export function EntityNode({ data, selected, width }: NodeProps<EntityFlowNode>) {
  const palette = entityColor(data.kind, data.color);
  if (data.display === 'zone') {
    return (
      <div
        className={`${styles.zoneNode} ${selected ? styles.nodeSelected : ''}`}
        style={{ borderColor: palette.stroke, background: `${palette.soft}cc` }}
      >
        <Resizer selected={selected} data={data} minWidth={200} minHeight={140} />
        <div className={styles.zoneHeader} style={{ background: palette.soft, borderBottomColor: palette.stroke }}>
          {data.imageUrl && <img className={styles.zoneImage} src={data.imageUrl} alt="" draggable={false} />}
          <span className={styles.nodeKind} style={{ color: palette.stroke }}>
            {KIND_LABELS[data.kind].singular} · zone
          </span>
          <span className={styles.nodeName}>{data.name || '(unnamed)'}</span>
          {data.childCount > 0 && <span className={styles.zoneCount}>{data.childCount} inside</span>}
        </div>
        {data.childCount === 0 && <span className={styles.zoneHint}>Drag objects in here – they become “part of” it.</span>}
        {connectHandle}
      </div>
    );
  }
  return (
    <div
      className={`${styles.entityNode} ${selected ? styles.nodeSelected : ''}`}
      style={{ borderTopColor: palette.stroke, ...(data.color ? { background: palette.soft } : {}), ...(width ? { width: '100%', maxWidth: 'none' } : {}) }}
    >
      <Resizer selected={selected} data={data} minWidth={120} minHeight={50} />
      {data.imageUrl && <img className={styles.nodeImage} src={data.imageUrl} alt="" draggable={false} />}
      <span className={styles.nodeKind} style={{ color: palette.stroke }}>
        {KIND_LABELS[data.kind].singular}
      </span>
      <span className={styles.nodeName}>{data.name || '(unnamed)'}</span>
      {data.subtitle && <span className={styles.nodeSubtitle}>{data.subtitle}</span>}
      {connectHandle}
    </div>
  );
}

export function BoundaryNode({ data, selected }: NodeProps<BoundaryFlowNode>) {
  const palette = MAP_PALETTE[data.color ?? 'blue'];
  const [editing, setEditing] = useState(false);
  return (
    <div
      className={`${styles.boundaryNode} ${selected ? styles.nodeSelected : ''}`}
      style={{ borderColor: palette.stroke, background: `${palette.soft}99` }}
    >
      <Resizer selected={selected} data={data} minWidth={160} minHeight={100} />
      {editing ? (
        <input
          className={`nodrag ${styles.boundaryTitleInput}`}
          autoFocus
          value={data.title}
          onChange={(e) => data.onTitleChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && setEditing(false)}
        />
      ) : (
        <span className={styles.boundaryTitle} style={{ color: palette.stroke }} onDoubleClick={() => setEditing(true)} title="Double-click to rename">
          {data.title || 'Area'}
        </span>
      )}
      {connectHandle}
    </div>
  );
}

export function NoteNode({ data, selected }: NodeProps<NoteFlowNode>) {
  const palette = MAP_PALETTE[data.color ?? 'yellow'];
  const [editing, setEditing] = useState(false);
  return (
    <div
      className={`${styles.noteNode} ${selected ? styles.nodeSelected : ''}`}
      style={{ background: palette.soft, borderColor: palette.stroke }}
      onDoubleClick={() => !editing && setEditing(true)}
    >
      <Resizer selected={selected} data={data} minWidth={160} minHeight={80} />
      {editing ? (
        <NoteEditor title={data.title} text={data.text} onChange={data.onChange} onDone={() => setEditing(false)} />
      ) : (
        <div className={`nowheel ${styles.noteBody}`} title="Double-click to edit">
          {data.title && <div className={styles.noteTitle}>{data.title}</div>}
          <MarkdownView source={data.text} compact emptyText="Double-click to write…" />
        </div>
      )}
      {connectHandle}
    </div>
  );
}

// --- hrany ---

interface Endpoint {
  x: number;
  y: number;
  position: Position;
}

// Bod na okraji obdélníku uzlu ve směru ke středu druhého uzlu + strana, ze které čára vychází.
function borderPoint(node: InternalNode, toward: InternalNode): Endpoint {
  const w = (node.measured.width ?? 0) / 2;
  const h = (node.measured.height ?? 0) / 2;
  const cx = node.internals.positionAbsolute.x + w;
  const cy = node.internals.positionAbsolute.y + h;
  const tx = toward.internals.positionAbsolute.x + (toward.measured.width ?? 0) / 2;
  const ty = toward.internals.positionAbsolute.y + (toward.measured.height ?? 0) / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy, position: Position.Right };
  const rx = Math.abs(dx) / (w || 1);
  const ry = Math.abs(dy) / (h || 1);
  const scale = 1 / Math.max(rx, ry);
  const position = rx >= ry ? (dx > 0 ? Position.Right : Position.Left) : dy > 0 ? Position.Bottom : Position.Top;
  return { x: cx + dx * scale, y: cy + dy * scale, position };
}

function edgePath(s: Endpoint, t: Endpoint, style: LineStyle, offset: number): [string, number, number] {
  if (style === 'curved' && offset === 0) {
    const [path, lx, ly] = getBezierPath({
      sourceX: s.x,
      sourceY: s.y,
      sourcePosition: s.position,
      targetX: t.x,
      targetY: t.y,
      targetPosition: t.position,
    });
    return [path, lx, ly];
  }
  if (style === 'orthogonal') {
    const [path, lx, ly] = getSmoothStepPath({
      sourceX: s.x,
      sourceY: s.y,
      sourcePosition: s.position,
      targetX: t.x,
      targetY: t.y,
      targetPosition: t.position,
      borderRadius: 8,
      offset: 20 + Math.abs(offset) / 2,
    });
    return [path, lx, ly];
  }
  const mx = (s.x + t.x) / 2;
  const my = (s.y + t.y) / 2;
  if (offset === 0) return [`M ${s.x},${s.y} L ${t.x},${t.y}`, mx, my];
  // Souběžné hrany: oblouk přes bod posunutý kolmo k úsečce.
  const len = Math.hypot(t.x - s.x, t.y - s.y) || 1;
  const nx = -(t.y - s.y) / len;
  const ny = (t.x - s.x) / len;
  const cx = mx + nx * offset * 2;
  const cy = my + ny * offset * 2;
  return [`M ${s.x},${s.y} Q ${cx},${cy} ${t.x},${t.y}`, mx + nx * offset, my + ny * offset];
}

// "Plovoucí" hrana: vede od okraje k okraji uzlů, nezávisle na úchytech.
export function FloatingEdge({ id, source, target, data, selected, markerEnd, markerStart }: EdgeProps<MapFlowEdge>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  if (!sourceNode || !targetNode || !data) return null;

  const s = borderPoint(sourceNode, targetNode);
  const t = borderPoint(targetNode, sourceNode);
  const [path, labelX, labelY] = edgePath(s, t, data.lineStyle, data.offset);
  const stroke = selected ? '#c8692c' : data.variant === 'route' && !data.color ? '#3c7d8f' : lineColor(data.color);
  const dash =
    data.variant === 'route' ? '7 5' : data.variant === 'link' ? '2 4' : data.variant === 'partOf' ? '5 4' : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        markerStart={markerStart}
        interactionWidth={18}
        style={{ stroke, strokeWidth: selected ? 2.5 : 1.6, strokeDasharray: dash }}
      />
      {data.label && data.showLabel && (
        <EdgeLabelRenderer>
          <button
            className={`nodrag nopan ${styles.edgeLabel} ${selected ? styles.edgeLabelSelected : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            onClick={data.onSelect}
          >
            {data.label}
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const nodeTypes = { entity: EntityNode, note: NoteNode, boundary: BoundaryNode };
export const edgeTypes = { floating: FloatingEdge };
