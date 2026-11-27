import { KIND_LABELS, type EntityKind } from '../../../shared/src/index.ts';

export function KindBadge({ kind }: { kind: EntityKind }) {
  return (
    <span className="badge" style={{ color: `var(--kind-${kind})` }}>
      {KIND_LABELS[kind].singular}
    </span>
  );
}

export function KindDot({ kind }: { kind: EntityKind }) {
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        flex: 'none',
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: `var(--kind-${kind})`,
      }}
    />
  );
}
