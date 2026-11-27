// Export myšlenkové mapy do obrázku (postup podle dokumentace React Flow "Download image").
import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';

const PADDING = 40;
const MAX_SIDE = 4000;

export async function exportMapImage(nodes: Node[], format: 'png' | 'svg', fileName: string): Promise<void> {
  const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewportEl || nodes.length === 0) return;
  const bounds = getNodesBounds(nodes);
  const width = Math.min(MAX_SIDE, Math.ceil(bounds.width + PADDING * 2));
  const height = Math.min(MAX_SIDE, Math.ceil(bounds.height + PADDING * 2));
  const viewport = getViewportForBounds(bounds, width, height, 0.1, 2, 0.05);

  const options = {
    backgroundColor: '#ffffff',
    width,
    height,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
    },
    // Úchyty pro spojování a změnu velikosti do obrázku nepatří.
    filter: (el: HTMLElement) =>
      !(el.classList?.contains('react-flow__handle') || el.classList?.contains('react-flow__resize-control')),
  };
  const dataUrl = format === 'png' ? await toPng(viewportEl, { ...options, pixelRatio: 2 }) : await toSvg(viewportEl, options);

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${fileName.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'mind-map'}.${format}`;
  a.click();
}
