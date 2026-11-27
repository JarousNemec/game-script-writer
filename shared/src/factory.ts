// Vytváření prázdných objektů. Každé id je náhodné a unikátní napříč celým projektem,
// takže odkazy jde čistit jen podle id bez ohledu na druh objektu.
import {
  SCHEMA_VERSION,
  type Area,
  type Challenge,
  type Character,
  type CustomField,
  type Cutscene,
  type DialogueLine,
  type EnemyType,
  type Group,
  type Idea,
  type Item,
  type Level,
  type MapLink,
  type MapNode,
  type MindMap,
  type Place,
  type Project,
  type Relation,
  type EntityRef,
  type Route,
  type Scene,
  type TimelineEvent,
  type Treasure,
} from './schema.ts';

export function newId(): string {
  return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

function base(name: string) {
  return {
    id: newId(),
    name,
    description: '',
    notes: '',
    imageAssetId: null,
    customFields: [] as CustomField[],
  };
}

export function createCharacter(name = 'New character'): Character {
  return { ...base(name), role: 'other', goal: '', groupId: null };
}

export function createEnemyType(name = 'New enemy type'): EnemyType {
  return { ...base(name), behavior: '', weapon: '', groupId: null };
}

export function createPlace(name = 'New place'): Place {
  return base(name);
}

export function createRoute(name = 'New route'): Route {
  return { ...base(name), fromPlaceId: null, toPlaceId: null, travelNotes: '' };
}

export function createItem(name = 'New item'): Item {
  return { ...base(name), kind: 'other' };
}

export function createGroup(name = 'New group'): Group {
  return { ...base(name), groupType: 'other' };
}

export function createScene(name = 'New scene'): Scene {
  return { ...base(name), placeId: null, characterIds: [], dialogue: [] };
}

export function createLevel(name = 'New level'): Level {
  return {
    ...base(name),
    introText: '',
    outroText: '',
    gameplayNotes: '',
    bossRef: null,
    enemyTypeIds: [],
    challenges: [],
    treasures: [],
    cutscenes: [],
    scenes: [],
  };
}

export function createArea(name = 'New area'): Area {
  return { ...base(name), placeId: null, levels: [] };
}

export function createTimelineEvent(name = 'New event'): TimelineEvent {
  return { ...base(name), timeLabel: '', sceneIds: [], characterIds: [], placeId: null };
}

export function createIdea(name = 'New note'): Idea {
  return {
    id: newId(),
    name,
    body: '',
    category: 'idea',
    pinned: false,
    done: false,
    createdAt: new Date().toISOString(),
  };
}

export function createDialogueLine(speakerId: string | null = null): DialogueLine {
  return { id: newId(), speakerId, direction: '', text: '' };
}

export function createChallenge(): Challenge {
  return { id: newId(), title: 'New challenge', description: '', reward: '' };
}

export function createTreasure(): Treasure {
  return { id: newId(), name: 'New treasure', description: '', hint: '' };
}

export function createCutscene(position: Cutscene['position'] = 'before'): Cutscene {
  return { id: newId(), title: 'New cutscene', position, script: '', assetIds: [] };
}

export function createRelation(
  from: EntityRef,
  to: EntityRef,
  label = '',
  description = '',
  type: Relation['type'] = 'normal',
): Relation {
  return { id: newId(), type, from, to, label, description, direction: 'forward', lineStyle: 'straight', color: null };
}

export function createMindMap(name = 'New map'): MindMap {
  return {
    id: newId(),
    name,
    description: '',
    nodes: [],
    links: [],
    settings: { showEdgeLabels: true, snapToGrid: false, showMinimap: false },
  };
}

// Uzel mapy: karta objektu (ref), poznámka nebo oblast.
export function createMapNode(
  nodeType: MapNode['nodeType'],
  position: { x: number; y: number },
  ref: EntityRef | null = null,
): MapNode {
  return {
    id: newId(),
    nodeType,
    ref: nodeType === 'entity' ? ref : null,
    display: 'card',
    title: nodeType === 'boundary' ? 'Area' : '',
    text: '',
    x: Math.round(position.x),
    y: Math.round(position.y),
    width: nodeType === 'boundary' ? 420 : nodeType === 'note' ? 220 : null,
    height: nodeType === 'boundary' ? 280 : null,
    color: nodeType === 'boundary' ? 'blue' : nodeType === 'note' ? 'yellow' : null,
  };
}

export function createMapLink(sourceNodeId: string, targetNodeId: string): MapLink {
  return {
    id: newId(),
    sourceNodeId,
    targetNodeId,
    label: '',
    description: '',
    direction: 'none',
    lineStyle: 'straight',
    color: null,
  };
}

export function createCustomField(): CustomField {
  return { id: newId(), key: '', value: '' };
}

export function createEmptyProject(title: string, now = new Date().toISOString()): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    // Skutečné id (název složky) přidělí server při založení.
    id: '',
    revision: 0,
    meta: {
      title,
      genre: '',
      logline: '',
      tone: '',
      synopsis: '',
      targetLevelCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    characters: [],
    enemyTypes: [],
    places: [],
    routes: [],
    items: [],
    groups: [],
    areas: [],
    timeline: [],
    ideas: [],
    relations: [],
    maps: [],
    assets: [],
  };
}
