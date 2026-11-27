// Mapování druhů objektů na sekce editoru a adresy (URL) v aplikaci.
import type { EntityKind, EntityRef } from '../../../shared/src/index.ts';

export type SectionId =
  | 'overview'
  | 'story'
  | 'characters'
  | 'enemies'
  | 'places'
  | 'routes'
  | 'items'
  | 'factions'
  | 'timeline'
  | 'notes'
  | 'maps'
  | 'assets';

export const KIND_SECTION: Record<EntityKind, SectionId> = {
  character: 'characters',
  enemyType: 'enemies',
  place: 'places',
  route: 'routes',
  item: 'items',
  faction: 'factions',
  area: 'story',
  level: 'story',
  scene: 'story',
  event: 'timeline',
  idea: 'notes',
};

export function sectionPath(projectId: string, section: SectionId, itemId?: string | null): string {
  const base = `/p/${encodeURIComponent(projectId)}/${section}`;
  return itemId ? `${base}/${encodeURIComponent(itemId)}` : base;
}

export function refPath(projectId: string, ref: EntityRef): string {
  return sectionPath(projectId, KIND_SECTION[ref.kind], ref.id);
}
