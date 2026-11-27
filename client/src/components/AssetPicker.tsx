// Výběr souboru (obrázek, video…) z projektu, případně rovnou nahrání nového.
import { useRef, useState } from 'react';
import type { Asset } from '../../../shared/src/index.ts';
import { assetUrl } from '../api.ts';
import { isImage, isVideo, uploadAndRegister } from '../lib/assets.ts';
import { useProject } from '../store/projectStore.ts';
import styles from './AssetPicker.module.scss';
import { Modal } from './Modal.tsx';

type Accept = 'image' | 'media';

export function AssetPreview({ asset, controls }: { asset: Asset; controls?: boolean }) {
  const project = useProject();
  const url = assetUrl(project.id, asset);
  if (isImage(asset)) return <img className={styles.media} src={url} alt={asset.originalName} />;
  if (isVideo(asset)) return <video className={styles.media} src={url} controls={controls} preload="metadata" />;
  if (asset.mime.startsWith('audio/')) {
    return controls ? <audio src={url} controls style={{ width: '100%' }} /> : <span className={styles.fileIcon}>♪</span>;
  }
  return <span className={styles.fileIcon}>?</span>;
}

interface ChooserProps {
  accept: Accept;
  onChoose: (asset: Asset) => void;
  onClose: () => void;
}

export function AssetChooser({ accept, onChoose, onClose }: ChooserProps) {
  const project = useProject();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const assets = project.assets.filter((a) => accept === 'media' || isImage(a));

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await uploadAndRegister([...files]);
      if (uploaded.length === 1) onChoose(uploaded[0]!);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={accept === 'image' ? 'Choose an image' : 'Choose a file'}
      onClose={onClose}
      wide
      footer={
        <>
          <input
            ref={inputRef}
            type="file"
            hidden
            multiple
            accept={accept === 'image' ? 'image/*' : 'image/*,video/*,audio/*'}
            onChange={(e) => void upload(e.target.files)}
          />
          <button className="btn primary" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? 'Uploading…' : 'Upload new…'}
          </button>
        </>
      }
    >
      {error && <p style={{ color: 'var(--danger)', marginBottom: 12 }}>{error}</p>}
      {assets.length === 0 ? (
        <p className="empty">No files in this project yet. Upload one.</p>
      ) : (
        <div className={styles.grid}>
          {assets.map((asset) => (
            <button key={asset.id} className={styles.tile} onClick={() => onChoose(asset)} title={asset.originalName}>
              <AssetPreview asset={asset} />
              <span className={styles.name}>{asset.originalName}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

interface ImagePickerProps {
  label?: string;
  value: string | null;
  onChange: (assetId: string | null) => void;
}

// Jeden obrázek u objektu (portrét postavy, ilustrace místa…).
export function ImagePicker({ label = 'Image', value, onChange }: ImagePickerProps) {
  const project = useProject();
  const [open, setOpen] = useState(false);
  const asset = value ? project.assets.find((a) => a.id === value) : undefined;
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <button className={styles.thumb} onClick={() => setOpen(true)} title="Choose image">
          {asset ? <AssetPreview asset={asset} /> : <span className="muted small">No image</span>}
        </button>
        <div className="stack" style={{ gap: 6 }}>
          <button className="btn small" onClick={() => setOpen(true)}>
            {asset ? 'Change…' : 'Choose…'}
          </button>
          {asset && (
            <button className="btn small ghost" onClick={() => onChange(null)}>
              Remove
            </button>
          )}
        </div>
      </div>
      {open && (
        <AssetChooser
          accept="image"
          onClose={() => setOpen(false)}
          onChoose={(a) => {
            onChange(a.id);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

interface MediaListPickerProps {
  label?: string;
  value: string[];
  onChange: (ids: string[]) => void;
}

// Více souborů (např. obrázky a video u cutscény).
export function MediaListPicker({ label = 'Files', value, onChange }: MediaListPickerProps) {
  const project = useProject();
  const [open, setOpen] = useState(false);
  const assets = value.map((id) => project.assets.find((a) => a.id === id)).filter((a): a is Asset => !!a);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className={styles.mediaList}>
        {assets.map((asset) => (
          <div key={asset.id} className={styles.mediaItem}>
            <AssetPreview asset={asset} controls />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className={styles.name}>{asset.originalName}</span>
              <button className="btn ghost icon" title="Remove" onClick={() => onChange(value.filter((v) => v !== asset.id))}>
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
      <div>
        <button className="btn small" onClick={() => setOpen(true)}>
          + Add file
        </button>
      </div>
      {open && (
        <AssetChooser
          accept="media"
          onClose={() => setOpen(false)}
          onChoose={(a) => {
            if (!value.includes(a.id)) onChange([...value, a.id]);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
