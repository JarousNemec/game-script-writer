// Soubory projektu: obrázky, ilustrace, videa cutscén, zvuky. Ukládají se do <projekt>/assets/.
import { useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { findUsages, removeAsset, type Asset } from '../../../shared/src/index.ts';
import { api } from '../api.ts';
import { AssetPreview } from '../components/AssetPicker.tsx';
import { Modal } from '../components/Modal.tsx';
import { UsedIn } from '../components/UsedIn.tsx';
import { formatSize, uploadAndRegister } from '../lib/assets.ts';
import { sectionPath } from '../lib/navigation.ts';
import { useProject, useProjectStore } from '../store/projectStore.ts';
import styles from './AssetsSection.module.scss';

export function AssetsSection() {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = project.assets.find((a) => a.id === itemId);

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await uploadAndRegister(files);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        <div>
          <h1>Files</h1>
          <p className="muted">Textures, illustrations, concept art, cutscene videos or music. Drop files anywhere on this page.</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          hidden
          multiple
          accept="image/*,video/*,audio/*"
          onChange={(e) => {
            void upload([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <button className="btn primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? 'Uploading…' : 'Upload files…'}
        </button>
      </div>
      {error && <p style={{ color: 'var(--danger)' }}>{error}</p>}
      <div
        className={`${styles.drop} ${dragOver ? styles.dragOver : ''}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void upload([...e.dataTransfer.files]);
        }}
      >
        {project.assets.length === 0 ? (
          <p className="empty">No files yet. Drag & drop images or videos here.</p>
        ) : (
          <div className={styles.grid}>
            {project.assets.map((asset) => (
              <button
                key={asset.id}
                className={styles.tile}
                onClick={() => navigate(sectionPath(project.id, 'assets', asset.id))}
                title={asset.originalName}
              >
                <div className={styles.preview}>
                  <AssetPreview asset={asset} />
                </div>
                <span className={styles.name}>{asset.originalName}</span>
                <span className="muted small">
                  {formatSize(asset.size)} · used {findUsages(project, asset.id).length}×
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {selected && <AssetDialog asset={selected} onClose={() => navigate(sectionPath(project.id, 'assets'))} />}
    </div>
  );
}

function AssetDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const project = useProject();
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    const usages = findUsages(project, asset.id).length;
    const question = usages > 0
      ? `This file is used in ${usages} place(s). Remove it from the project? The file is moved to assets/.trash.`
      : 'Remove this file from the project? The file is moved to assets/.trash.';
    if (!window.confirm(question)) return;
    try {
      await api.deleteAssetFile(project.id, asset.fileName);
      useProjectStore.getState().replace(removeAsset(project, asset.id));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal
      title={asset.originalName}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn danger" onClick={() => void remove()}>
            Remove file
          </button>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div className="stack">
        <div className={styles.big}>
          <AssetPreview asset={asset} controls />
        </div>
        <p className="muted small">
          {asset.mime} · {formatSize(asset.size)} · uploaded {new Date(asset.uploadedAt).toLocaleString()} · stored as assets/
          {asset.fileName}
        </p>
        {error && <p style={{ color: 'var(--danger)' }}>{error}</p>}
        <UsedIn targetId={asset.id} />
      </div>
    </Modal>
  );
}
