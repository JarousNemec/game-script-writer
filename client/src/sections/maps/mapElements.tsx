// Vlastní uzly a hrany myšlenkové mapy.
import {
  BaseEdge,
  EdgeLabelRenderer,
  Handle,
  Position,
  useInternalNode,
  type Edge,
  type EdgeProps,
  type InternalNode,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { KIND_LABELS, type EntityKind } from '../../../../shared/src/index.ts';
import styles from './maps.module.scss';

export type EntityNodeData = {
  kind: EntityKind;
  name: string;
  subtitle: string;
  imageUrl: string | null;
};

export type NoteNodeData = {
  text: string;
  onTextChange: (text: string) => void;
};

export type EntityFlowNode = Node<EntityNodeData, 'entity'>;
export type NoteFlowNode = Node<NoteNodeData, 'note'>;
export type MapFlowNode = EntityFlowNode | NoteFlowNode;

export type EdgeVariant = 'relation' | 'route' | 'link';

export type MapEdgeData = {
  variant: EdgeVariant;
  label: string;
  // Posun od přímky, když mezi dvěma uzly vede víc spojnic.
  offset: number;
  onSelect: () => void;
};

export type MapFlowEdge = Edge<MapEdgeData, 'floating'>;

export function EntityNode({ data, selected }: NodeProps<EntityFlowNode>) {
  return (
    <div
      className={`${styles.entityNode} ${selected ? styles.nodeSelected : ''}`}
      style={{ borderTopColor: `var(--kind-${data.kind})` }}
    >
      {data.imageUrl && <img className={styles.nodeImage} src={data.imageUrl} alt="" draggable={false} />}
      <span className={styles.nodeKind} style={{ color: `var(--kind-${data.kind})` }}>
        {KIND_LABELS[data.kind].singular}
      </span>
      <span className={styles.nodeName}>{data.name || '(unnamed)'}</span>
      {data.subtitle && <span className={styles.nodeSubtitle}>{data.subtitle}</span>}
      <Handle type="source" position={Position.Right} className={styles.handle} title="Drag to another object to connect" />
    </div>
  );
}

export function NoteNode({ data, selected }: NodeProps<NoteFlowNode>) {
  return (
    <div className={`${styles.noteNode} ${selected ? styles.nodeSelected : ''}`}>
      <textarea
        className={`nodrag ${styles.noteText}`}
        value={data.text}
        placeholder="Note…"
        onChange={(e) => data.onTextChange(e.target.value)}
      />
      <Handle type="source" position={Position.Right} className={styles.handle} title="Drag to connect" />
    </div>
  );
}

// Bod na okraji obdélníku uzlu ve směru ke středu druhého uzlu.
function borderPoint(node: InternalNode, toward: InternalNode) {
  const w = (node.measured.width ?? 0) / 2;
  const h = (node.measured.height ?? 0) / 2;
  const cx = node.internals.positionAbsolute.x + w;
  const cy = node.internals.positionAbsolute.y + h;
  const tx = toward.internals.positionAbsolute.x + (toward.measured.width ?? 0) / 2;
  const ty = toward.internals.positionAbsolute.y + (toward.measured.height ?? 0) / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scale = 1 / Math.max(Math.abs(dx) / (w || 1), Math.abs(dy) / (h || 1));
  return { x: cx + dx * scale, y: cy + dy * scale };
}

// "Plovoucí" hrana: vede od okraje k okraji uzlů, nezávisle na úchytech.
export function FloatingEdge({ source, target, data, selected, markerEnd, style }: EdgeProps<MapFlowEdge>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  if (!sourceNode || !targetNode || !data) return null;

  const s = borderPoint(sourceNode, targetNode);
  const t = borderPoint(targetNode, sourceNode);
  const mx = (s.x + t.x) / 2;
  const my = (s.y + t.y) / 2;
  const len = Math.hypot(t.x - s.x, t.y - s.y) || 1;
  // Kolmice k úsečce – pro rozestup souběžných hran.
  const nx = -(t.y - s.y) / len;
  const ny = (t.x - s.x) / len;
  const cx = mx + nx * data.offset * 2;
  const cy = my + ny * data.offset * 2;
  const path = data.offset === 0 ? `M ${s.x},${s.y} L ${t.x},${t.y}` : `M ${s.x},${s.y} Q ${cx},${cy} ${t.x},${t.y}`;
  const labelX = data.offset === 0 ? mx : mx + nx * data.offset;
  const labelY = data.offset === 0 ? my : my + ny * data.offset;

  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        style={{
          ...style,
          stroke: selected ? 'var(--accent)' : data.variant === 'route' ? 'var(--kind-route)' : '#8b94a3',
          strokeWidth: selected ? 2.5 : 1.6,
          strokeDasharray: data.variant === 'route' ? '7 5' : data.variant === 'link' ? '2 4' : undefined,
        }}
      />
      {data.label && (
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

export const nodeTypes = { entity: EntityNode, note: NoteNode };
export const edgeTypes = { floating: FloatingEdge };
