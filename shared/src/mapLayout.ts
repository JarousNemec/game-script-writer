// Geometrie myšlenkové mapy: co leží v které oblasti / zóně, vazby "part of" ze zón,
// zarovnání a rozmístění. Bez Reactu – rozměry uzlů dodává volající (změřené z plátna).
import { createRelation } from './factory.ts';
import type { EntityRef, MapNode, MindMap, Project, Relation } from './schema.ts';

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

// Změřené rozměry uzlů na plátně (pro uzly s automatickou velikostí).
export type SizeLookup = (nodeId: string) => Size | undefined;

const FALLBACK_SIZE: Record<MapNode['nodeType'], Size> = {
  entity: { width: 160, height: 64 },
  note: { width: 220, height: 120 },
  boundary: { width: 420, height: 280 },
};

export const ZONE_DEFAULT_SIZE: Size = { width: 380, height: 260 };

export function isContainer(node: MapNode): boolean {
  return node.nodeType === 'boundary' || (node.nodeType === 'entity' && node.display === 'zone');
}

export function isZone(node: MapNode): boolean {
  return node.nodeType === 'entity' && node.display === 'zone' && node.ref !== null;
}

export function nodeRect(node: MapNode, sizes?: SizeLookup): Rect {
  const measured = sizes?.(node.id);
  const fallback = isZone(node) ? ZONE_DEFAULT_SIZE : FALLBACK_SIZE[node.nodeType];
  return {
    x: node.x,
    y: node.y,
    width: node.width ?? measured?.width ?? fallback.width,
    height: node.height ?? measured?.height ?? fallback.height,
  };
}

const area = (r: Rect) => r.width * r.height;

// Kontejner uzlu = nejmenší oblast/zóna, ve které leží jeho střed a která je větší než uzel sám
// (tím se vyloučí cykly).
export function containerOf(map: MindMap, nodeId: string, sizes?: SizeLookup): MapNode | undefined {
  const node = map.nodes.find((n) => n.id === nodeId);
  if (!node) return undefined;
  const r = nodeRect(node, sizes);
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  let best: { node: MapNode; area: number } | undefined;
  for (const candidate of map.nodes) {
    if (candidate.id === nodeId || !isContainer(candidate)) continue;
    const c = nodeRect(candidate, sizes);
    if (area(c) <= area(r)) continue;
    if (cx < c.x || cx > c.x + c.width || cy < c.y || cy > c.y + c.height) continue;
    if (!best || area(c) < best.area) best = { node: candidate, area: area(c) };
  }
  return best?.node;
}

// Pro každý uzel id jeho kontejneru (nebo null).
export function parentsOf(map: MindMap, sizes?: SizeLookup): Map<string, string | null> {
  return new Map(map.nodes.map((n) => [n.id, containerOf(map, n.id, sizes)?.id ?? null]));
}

// Všechny uzly uvnitř kontejneru, i vnořené hlouběji.
export function descendants(map: MindMap, containerId: string, sizes?: SizeLookup): string[] {
  const parents = parentsOf(map, sizes);
  const result: string[] = [];
  const queue = [containerId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const [id, parent] of parents) {
      if (parent === current && !result.includes(id)) {
        result.push(id);
        queue.push(id);
      }
    }
  }
  return result;
}

export function depthOf(parents: Map<string, string | null>, nodeId: string): number {
  let depth = 0;
  let current = parents.get(nodeId) ?? null;
  while (current && depth < 50) {
    depth++;
    current = parents.get(current) ?? null;
  }
  return depth;
}

// Nejbližší zónová karta nad uzlem; oblasti (boundary) se přeskakují jako průhledné.
export function zoneAncestor(map: MindMap, nodeId: string, parents: Map<string, string | null>): MapNode | undefined {
  let current = parents.get(nodeId) ?? null;
  for (let guard = 0; current && guard < 50; guard++) {
    const node = map.nodes.find((n) => n.id === current);
    if (!node) return undefined;
    if (isZone(node)) return node;
    current = parents.get(current) ?? null;
  }
  return undefined;
}

export interface PartOfChange {
  child: EntityRef;
  parent: EntityRef;
}

export interface ReconcileResult {
  project: Project;
  added: PartOfChange[];
  removed: PartOfChange[];
}

// Srovná vazby "part of" s tím, co na mapě leží v zónových kartách. Spravuje jen vazby,
// jejichž cíl je na této mapě zobrazený jako zóna – vazby k objektům mimo mapu nebo ke kartám
// zůstávají (přepnutí zóny zpět na kartu data nemaže).
export function reconcilePartOf(project: Project, mapId: string, sizes?: SizeLookup): ReconcileResult {
  const map = project.maps.find((m) => m.id === mapId);
  if (!map) return { project, added: [], removed: [] };
  const parents = parentsOf(map, sizes);
  const managedZones = new Set(map.nodes.filter(isZone).map((n) => n.ref!.id));

  let relations: Relation[] = project.relations;
  const added: PartOfChange[] = [];
  const removed: PartOfChange[] = [];

  for (const node of map.nodes) {
    if (node.nodeType !== 'entity' || !node.ref) continue;
    const child = node.ref;
    const zone = zoneAncestor(map, node.id, parents);
    const desired = zone?.ref ?? null;

    const stale = relations.filter(
      (r) => r.type === 'partOf' && r.from.id === child.id && managedZones.has(r.to.id) && r.to.id !== desired?.id,
    );
    if (stale.length > 0) {
      relations = relations.filter((r) => !stale.includes(r));
      removed.push(...stale.map((r) => ({ child, parent: r.to })));
    }
    if (desired && !relations.some((r) => r.type === 'partOf' && r.from.id === child.id && r.to.id === desired.id)) {
      relations = [...relations, createRelation(child, desired, 'part of', '', 'partOf')];
      added.push({ child, parent: desired });
    }
  }

  if (added.length === 0 && removed.length === 0) return { project, added, removed };
  return { project: { ...project, relations }, added, removed };
}

// Vazby "part of", které na dané mapě vyjadřuje vnoření do zóny – ty se jako čára nekreslí.
export function nestedPartOfIds(project: Project, map: MindMap, sizes?: SizeLookup): Set<string> {
  const parents = parentsOf(map, sizes);
  const result = new Set<string>();
  for (const node of map.nodes) {
    if (!node.ref) continue;
    const zone = zoneAncestor(map, node.id, parents);
    if (!zone?.ref) continue;
    for (const r of project.relations) {
      if (r.type === 'partOf' && r.from.id === node.ref.id && r.to.id === zone.ref.id) result.add(r.id);
    }
  }
  return result;
}

// --- zarovnání a rozmístění ---

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export interface Positioned extends Rect {
  id: string;
}

export function alignNodes(items: Positioned[], mode: AlignMode): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  if (items.length < 2) return result;
  const left = Math.min(...items.map((i) => i.x));
  const right = Math.max(...items.map((i) => i.x + i.width));
  const top = Math.min(...items.map((i) => i.y));
  const bottom = Math.max(...items.map((i) => i.y + i.height));
  for (const i of items) {
    let { x, y } = i;
    if (mode === 'left') x = left;
    if (mode === 'right') x = right - i.width;
    if (mode === 'center') x = (left + right) / 2 - i.width / 2;
    if (mode === 'top') y = top;
    if (mode === 'bottom') y = bottom - i.height;
    if (mode === 'middle') y = (top + bottom) / 2 - i.height / 2;
    result.set(i.id, { x: Math.round(x), y: Math.round(y) });
  }
  return result;
}

// Rovnoměrné mezery mezi prvky; krajní prvky zůstanou na místě.
export function distributeNodes(items: Positioned[], axis: 'horizontal' | 'vertical'): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  if (items.length < 3) return result;
  const horizontal = axis === 'horizontal';
  const sorted = [...items].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const start = horizontal ? first.x : first.y;
  const end = horizontal ? last.x + last.width : last.y + last.height;
  const total = sorted.reduce((sum, i) => sum + (horizontal ? i.width : i.height), 0);
  const gap = (end - start - total) / (sorted.length - 1);
  let cursor = start;
  for (const i of sorted) {
    result.set(i.id, horizontal ? { x: Math.round(cursor), y: i.y } : { x: i.x, y: Math.round(cursor) });
    cursor += (horizontal ? i.width : i.height) + gap;
  }
  return result;
}
