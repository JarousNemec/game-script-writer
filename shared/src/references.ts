// Hledání objektů, zpětných odkazů ("Used in") a mazání s úklidem všech odkazů.
import type {
  Area,
  EntityKind,
  EntityRef,
  Idea,
  Level,
  Project,
  Scene,
} from './schema.ts';

export const KIND_LABELS: Record<EntityKind, { singular: string; plural: string }> = {
  character: { singular: 'Character', plural: 'Characters' },
  enemyType: { singular: 'Enemy type', plural: 'Enemy types' },
  place: { singular: 'Place', plural: 'Places' },
  route: { singular: 'Route', plural: 'Routes' },
  item: { singular: 'Item', plural: 'Items' },
  faction: { singular: 'Faction', plural: 'Factions' },
  area: { singular: 'Area', plural: 'Areas' },
  level: { singular: 'Level', plural: 'Levels' },
  scene: { singular: 'Scene', plural: 'Scenes' },
  event: { singular: 'Timeline event', plural: 'Timeline events' },
  idea: { singular: 'Note', plural: 'Notes & ideas' },
};

export interface NamedEntity {
  id: string;
  name: string;
}

export function allLevels(project: Project): Level[] {
  return project.areas.flatMap((area) => area.levels);
}

export function allScenes(project: Project): Scene[] {
  return allLevels(project).flatMap((level) => level.scenes);
}

export function listEntities(project: Project, kind: EntityKind): NamedEntity[] {
  switch (kind) {
    case 'character':
      return project.characters;
    case 'enemyType':
      return project.enemyTypes;
    case 'place':
      return project.places;
    case 'route':
      return project.routes;
    case 'item':
      return project.items;
    case 'faction':
      return project.factions;
    case 'area':
      return project.areas;
    case 'level':
      return allLevels(project);
    case 'scene':
      return allScenes(project);
    case 'event':
      return project.timeline;
    case 'idea':
      return project.ideas;
  }
}

export function findEntity(project: Project, ref: EntityRef): NamedEntity | undefined {
  return listEntities(project, ref.kind).find((entity) => entity.id === ref.id);
}

export function entityName(project: Project, ref: EntityRef | null): string {
  if (!ref) return '';
  const entity = findEntity(project, ref);
  return entity ? entity.name || `(unnamed ${KIND_LABELS[ref.kind].singular.toLowerCase()})` : '(deleted)';
}

// Kde v projektu leží level/scéna – potřeba pro navigaci a mazání.
export function locateLevel(project: Project, levelId: string): { area: Area; level: Level } | undefined {
  for (const area of project.areas) {
    const level = area.levels.find((l) => l.id === levelId);
    if (level) return { area, level };
  }
  return undefined;
}

export function locateScene(
  project: Project,
  sceneId: string,
): { area: Area; level: Level; scene: Scene } | undefined {
  for (const area of project.areas) {
    for (const level of area.levels) {
      const scene = level.scenes.find((s) => s.id === sceneId);
      if (scene) return { area, level, scene };
    }
  }
  return undefined;
}

export interface Usage {
  // Objekt, ve kterém odkaz leží (kam má "Used in" navigovat); null = mapa.
  owner: EntityRef | null;
  mapId?: string;
  label: string;
}

// Všechna místa, která odkazují na objekt s daným id.
export function findUsages(project: Project, targetId: string): Usage[] {
  const usages: Usage[] = [];
  const add = (owner: EntityRef | null, label: string, mapId?: string) =>
    usages.push({ owner, label, ...(mapId ? { mapId } : {}) });

  for (const c of project.characters) {
    if (c.factionId === targetId) add({ kind: 'character', id: c.id }, `Character "${c.name}" – faction`);
  }
  for (const e of project.enemyTypes) {
    if (e.factionId === targetId) add({ kind: 'enemyType', id: e.id }, `Enemy type "${e.name}" – faction`);
  }
  for (const r of project.routes) {
    if (r.fromPlaceId === targetId) add({ kind: 'route', id: r.id }, `Route "${r.name}" – starts here`);
    if (r.toPlaceId === targetId) add({ kind: 'route', id: r.id }, `Route "${r.name}" – ends here`);
  }
  for (const area of project.areas) {
    if (area.placeId === targetId) add({ kind: 'area', id: area.id }, `Area "${area.name}" – place`);
    for (const level of area.levels) {
      const levelRef: EntityRef = { kind: 'level', id: level.id };
      if (level.bossRef?.id === targetId) add(levelRef, `Level "${level.name}" – boss`);
      if (level.enemyTypeIds.includes(targetId)) add(levelRef, `Level "${level.name}" – enemies`);
      for (const cutscene of level.cutscenes) {
        if (cutscene.assetIds.includes(targetId)) add(levelRef, `Level "${level.name}" – cutscene "${cutscene.title}"`);
      }
      for (const scene of level.scenes) {
        const sceneRef: EntityRef = { kind: 'scene', id: scene.id };
        if (scene.placeId === targetId) add(sceneRef, `Scene "${scene.name}" – place`);
        if (scene.characterIds.includes(targetId)) add(sceneRef, `Scene "${scene.name}" – present`);
        const lines = scene.dialogue.filter((line) => line.speakerId === targetId).length;
        if (lines > 0) add(sceneRef, `Scene "${scene.name}" – speaks ${lines}× in dialogue`);
      }
    }
  }
  for (const event of project.timeline) {
    const ref: EntityRef = { kind: 'event', id: event.id };
    if (event.placeId === targetId) add(ref, `Timeline "${event.name}" – place`);
    if (event.characterIds.includes(targetId)) add(ref, `Timeline "${event.name}" – involved`);
    if (event.sceneIds.includes(targetId)) add(ref, `Timeline "${event.name}" – linked scene`);
  }
  for (const relation of project.relations) {
    const label = relation.label || 'related';
    if (relation.type === 'partOf') {
      if (relation.from.id === targetId) add(relation.to, `Part of ${entityName(project, relation.to)}`);
      else if (relation.to.id === targetId) add(relation.from, `Contains ${entityName(project, relation.from)}`);
      continue;
    }
    if (relation.from.id === targetId) {
      add(relation.to, `Relation "${label}" → ${entityName(project, relation.to)}`);
    } else if (relation.to.id === targetId) {
      add(relation.from, `Relation "${label}" ← ${entityName(project, relation.from)}`);
    }
  }
  for (const map of project.maps) {
    if (map.nodes.some((node) => node.ref?.id === targetId)) add(null, `Mind map "${map.name}"`, map.id);
  }
  // Obrázky (imageAssetId) objektů s plným základem.
  const withImages = [
    ...project.characters.map((e) => ({ e, kind: 'character' as const })),
    ...project.enemyTypes.map((e) => ({ e, kind: 'enemyType' as const })),
    ...project.places.map((e) => ({ e, kind: 'place' as const })),
    ...project.routes.map((e) => ({ e, kind: 'route' as const })),
    ...project.items.map((e) => ({ e, kind: 'item' as const })),
    ...project.factions.map((e) => ({ e, kind: 'faction' as const })),
    ...project.areas.map((e) => ({ e, kind: 'area' as const })),
    ...allLevels(project).map((e) => ({ e, kind: 'level' as const })),
    ...allScenes(project).map((e) => ({ e, kind: 'scene' as const })),
    ...project.timeline.map((e) => ({ e, kind: 'event' as const })),
  ];
  for (const { e, kind } of withImages) {
    if (e.imageAssetId === targetId) add({ kind, id: e.id }, `${KIND_LABELS[kind].singular} "${e.name}" – image`);
  }
  return usages;
}

const without = (ids: string[], removed: Set<string>) => ids.filter((id) => !removed.has(id));
const orNull = (id: string | null, removed: Set<string>) => (id !== null && removed.has(id) ? null : id);

// Smaže objekt a odstraní všechny odkazy na něj. Smazání oblasti/levelu bere s sebou
// i vnořené levely a scény (a čistí odkazy i na ně). Vrací novou kopii projektu.
export function removeEntity(project: Project, ref: EntityRef): Project {
  const next = structuredClone(project);
  const removed = new Set<string>([ref.id]);

  switch (ref.kind) {
    case 'character':
      next.characters = next.characters.filter((e) => e.id !== ref.id);
      break;
    case 'enemyType':
      next.enemyTypes = next.enemyTypes.filter((e) => e.id !== ref.id);
      break;
    case 'place':
      next.places = next.places.filter((e) => e.id !== ref.id);
      break;
    case 'route':
      next.routes = next.routes.filter((e) => e.id !== ref.id);
      break;
    case 'item':
      next.items = next.items.filter((e) => e.id !== ref.id);
      break;
    case 'faction':
      next.factions = next.factions.filter((e) => e.id !== ref.id);
      break;
    case 'event':
      next.timeline = next.timeline.filter((e) => e.id !== ref.id);
      break;
    case 'idea':
      next.ideas = next.ideas.filter((e: Idea) => e.id !== ref.id);
      break;
    case 'area': {
      const area = next.areas.find((a) => a.id === ref.id);
      area?.levels.forEach((level) => {
        removed.add(level.id);
        level.scenes.forEach((scene) => removed.add(scene.id));
      });
      next.areas = next.areas.filter((a) => a.id !== ref.id);
      break;
    }
    case 'level':
      for (const area of next.areas) {
        const level = area.levels.find((l) => l.id === ref.id);
        level?.scenes.forEach((scene) => removed.add(scene.id));
        area.levels = area.levels.filter((l) => l.id !== ref.id);
      }
      break;
    case 'scene':
      for (const level of allLevels(next)) {
        level.scenes = level.scenes.filter((s) => s.id !== ref.id);
      }
      break;
  }

  cleanReferences(next, removed);
  return next;
}

// Smaže metadata souboru a odkazy na něj (soubor na disku řeší server).
export function removeAsset(project: Project, assetId: string): Project {
  const next = structuredClone(project);
  next.assets = next.assets.filter((a) => a.id !== assetId);
  cleanReferences(next, new Set([assetId]));
  return next;
}

function cleanReferences(project: Project, removed: Set<string>): void {
  for (const c of project.characters) c.factionId = orNull(c.factionId, removed);
  for (const e of project.enemyTypes) e.factionId = orNull(e.factionId, removed);
  for (const r of project.routes) {
    r.fromPlaceId = orNull(r.fromPlaceId, removed);
    r.toPlaceId = orNull(r.toPlaceId, removed);
  }
  for (const area of project.areas) {
    area.placeId = orNull(area.placeId, removed);
    for (const level of area.levels) {
      if (level.bossRef && removed.has(level.bossRef.id)) level.bossRef = null;
      level.enemyTypeIds = without(level.enemyTypeIds, removed);
      for (const cutscene of level.cutscenes) cutscene.assetIds = without(cutscene.assetIds, removed);
      for (const scene of level.scenes) {
        scene.placeId = orNull(scene.placeId, removed);
        scene.characterIds = without(scene.characterIds, removed);
        for (const line of scene.dialogue) line.speakerId = orNull(line.speakerId, removed);
      }
    }
  }
  for (const event of project.timeline) {
    event.placeId = orNull(event.placeId, removed);
    event.characterIds = without(event.characterIds, removed);
    event.sceneIds = without(event.sceneIds, removed);
  }
  project.relations = project.relations.filter((r) => !removed.has(r.from.id) && !removed.has(r.to.id));
  for (const map of project.maps) {
    const goneNodes = new Set(map.nodes.filter((n) => n.ref && removed.has(n.ref.id)).map((n) => n.id));
    map.nodes = map.nodes.filter((n) => !goneNodes.has(n.id));
    map.links = map.links.filter((l) => !goneNodes.has(l.sourceNodeId) && !goneNodes.has(l.targetNodeId));
  }
  const entitiesWithImage = [
    ...project.characters,
    ...project.enemyTypes,
    ...project.places,
    ...project.routes,
    ...project.items,
    ...project.factions,
    ...project.areas,
    ...allLevels(project),
    ...allScenes(project),
    ...project.timeline,
  ];
  for (const e of entitiesWithImage) e.imageAssetId = orNull(e.imageAssetId, removed);
}
