// Mazání objektu s potvrzením, které ukáže, odkud všude odkazy zmizí.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { KIND_LABELS, findUsages, removeEntity, type EntityRef } from '../../../shared/src/index.ts';
import { useProject, useProjectStore } from '../store/projectStore.ts';
import { Modal } from './Modal.tsx';

interface Props {
  entityRef: EntityRef;
  name: string;
  // Kam přejít po smazání (typicky seznam sekce).
  afterDeletePath: string;
  extraWarning?: string;
  small?: boolean;
}

export function DeleteEntityButton({ entityRef, name, afterDeletePath, extraWarning, small }: Props) {
  const [open, setOpen] = useState(false);
  const project = useProject();
  const navigate = useNavigate();
  const label = KIND_LABELS[entityRef.kind].singular.toLowerCase();

  const confirm = () => {
    useProjectStore.getState().replace(removeEntity(project, entityRef));
    setOpen(false);
    navigate(afterDeletePath);
  };

  const usages = open ? findUsages(project, entityRef.id) : [];

  return (
    <>
      <button className={`btn danger ${small ? 'small' : ''}`} onClick={() => setOpen(true)}>
        Delete {label}
      </button>
      {open && (
        <Modal
          title={`Delete ${label}?`}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button className="btn" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button className="btn primary danger-fill" onClick={confirm}>
                Delete
              </button>
            </>
          }
        >
          <div className="stack">
            <p>
              <strong>{name || '(unnamed)'}</strong> will be deleted. You can bring it back with Undo (Ctrl+Z).
            </p>
            {extraWarning && <p className="muted">{extraWarning}</p>}
            {usages.length > 0 && (
              <div>
                <p className="muted">It will also be removed from:</p>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {usages.map((u, i) => (
                    <li key={i}>{u.label}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
