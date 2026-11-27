// Nahrání souborů na server a zápis jejich metadat do projektu.
import type { Asset } from '../../../shared/src/index.ts';
import { api } from '../api.ts';
import { useProjectStore } from '../store/projectStore.ts';

export async function uploadAndRegister(files: File[]): Promise<Asset[]> {
  const project = useProjectStore.getState().project;
  if (!project || files.length === 0) return [];
  const assets = await api.uploadAssets(project.id, files);
  useProjectStore.getState().update((draft) => {
    draft.assets.push(...assets);
  });
  return assets;
}

export function isImage(asset: Asset): boolean {
  return asset.mime.startsWith('image/');
}

export function isVideo(asset: Asset): boolean {
  return asset.mime.startsWith('video/');
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
