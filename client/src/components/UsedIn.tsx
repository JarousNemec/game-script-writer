// Zpětné odkazy: kde všude je objekt použitý. Klik vede na dané místo.
import { Link } from 'react-router';
import { findUsages } from '../../../shared/src/index.ts';
import { refPath, sectionPath } from '../lib/navigation.ts';
import { useProject } from '../store/projectStore.ts';
import { KindDot } from './KindBadge.tsx';

export function UsedIn({ targetId }: { targetId: string }) {
  const project = useProject();
  const usages = findUsages(project, targetId);
  return (
    <div className="field">
      <span className="label">Used in</span>
      {usages.length === 0 ? (
        <span className="muted small">Not referenced anywhere yet.</span>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
          {usages.map((u, i) => (
            <li key={i} className="row small">
              {u.owner && <KindDot kind={u.owner.kind} />}
              <Link to={u.owner ? refPath(project.id, u.owner) : sectionPath(project.id, 'maps', u.mapId)}>{u.label}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
