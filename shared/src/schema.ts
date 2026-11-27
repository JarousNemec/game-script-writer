// Jediný zdroj pravdy o tvaru project.json. Typy se odvozují ze schémat (z.infer),
// server podle nich validuje každé uložení i načtení.
import { z } from 'zod';

export const SCHEMA_VERSION = 3;

export const ENTITY_KINDS = [
  'character',
  'enemyType',
  'place',
  'route',
  'item',
  'group',
  'area',
  'level',
  'scene',
  'event',
  'idea',
] as const;

export const entityKindSchema = z.enum(ENTITY_KINDS);

export const entityRefSchema = z.object({
  kind: entityKindSchema,
  id: z.string(),
});

const idSchema = z.string().min(1);
const nullableId = idSchema.nullable();

export const customFieldSchema = z.object({
  id: idSchema,
  key: z.string(),
  value: z.string(),
});

// Společný základ všech pojmenovaných objektů projektu.
const entityBase = {
  id: idSchema,
  name: z.string(),
  description: z.string(),
  notes: z.string(),
  imageAssetId: nullableId,
  customFields: z.array(customFieldSchema),
};

export const CHARACTER_ROLES = ['hero', 'villain', 'ally', 'npc', 'other'] as const;
export const ITEM_KINDS = ['weapon', 'artifact', 'key', 'consumable', 'other'] as const;
export const IDEA_CATEGORIES = ['idea', 'question', 'todo', 'research', 'other'] as const;
export const CUTSCENE_POSITIONS = ['before', 'after'] as const;

export const characterSchema = z.object({
  ...entityBase,
  role: z.enum(CHARACTER_ROLES),
  goal: z.string(),
  groupId: nullableId,
});

export const enemyTypeSchema = z.object({
  ...entityBase,
  behavior: z.string(),
  weapon: z.string(),
  groupId: nullableId,
});

export const placeSchema = z.object({ ...entityBase });

export const routeSchema = z.object({
  ...entityBase,
  fromPlaceId: nullableId,
  toPlaceId: nullableId,
  travelNotes: z.string(),
});

export const itemSchema = z.object({
  ...entityBase,
  kind: z.enum(ITEM_KINDS),
});

// Organizovaná skupina: rodina, mafiánská rodina, politická strana, firma…
export const GROUP_TYPES = ['family', 'crime', 'political', 'company', 'guild', 'military', 'religious', 'other'] as const;

export const groupSchema = z.object({
  ...entityBase,
  groupType: z.enum(GROUP_TYPES),
});

export const dialogueLineSchema = z.object({
  id: idSchema,
  speakerId: nullableId,
  // Pokyn k replice – emoce nebo akce, např. "angrily", "draws a revolver".
  direction: z.string(),
  text: z.string(),
});

export const sceneSchema = z.object({
  ...entityBase,
  placeId: nullableId,
  characterIds: z.array(idSchema),
  dialogue: z.array(dialogueLineSchema),
});

export const challengeSchema = z.object({
  id: idSchema,
  title: z.string(),
  description: z.string(),
  reward: z.string(),
});

export const treasureSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string(),
  hint: z.string(),
});

export const cutsceneSchema = z.object({
  id: idSchema,
  title: z.string(),
  position: z.enum(CUTSCENE_POSITIONS),
  script: z.string(),
  assetIds: z.array(idSchema),
});

export const levelSchema = z.object({
  ...entityBase,
  introText: z.string(),
  outroText: z.string(),
  gameplayNotes: z.string(),
  // Boss může být pojmenovaná postava i typ nepřítele.
  bossRef: entityRefSchema.nullable(),
  enemyTypeIds: z.array(idSchema),
  challenges: z.array(challengeSchema),
  treasures: z.array(treasureSchema),
  cutscenes: z.array(cutsceneSchema),
  scenes: z.array(sceneSchema),
});

export const areaSchema = z.object({
  ...entityBase,
  placeId: nullableId,
  levels: z.array(levelSchema),
});

export const timelineEventSchema = z.object({
  ...entityBase,
  // Volný popisek času ("day 3", "10 years ago") – osa se řadí jen pořadím v poli.
  timeLabel: z.string(),
  sceneIds: z.array(idSchema),
  characterIds: z.array(idSchema),
  placeId: nullableId,
});

export const ideaSchema = z.object({
  id: idSchema,
  name: z.string(),
  body: z.string(),
  category: z.enum(IDEA_CATEGORIES),
  pinned: z.boolean(),
  done: z.boolean(),
  createdAt: z.string(),
});

// Tlumená paleta barev pro prvky map (ukládá se klíč, ne hex – vzhled zůstane jednotný).
export const MAP_COLORS = ['gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple'] as const;
export const LINE_DIRECTIONS = ['forward', 'both', 'none'] as const;
export const LINE_STYLES = ['straight', 'orthogonal', 'curved'] as const;
export const RELATION_TYPES = ['normal', 'partOf'] as const;
export const MAP_NODE_TYPES = ['entity', 'note', 'boundary'] as const;
export const NODE_DISPLAYS = ['card', 'zone'] as const;

const mapColorSchema = z.enum(MAP_COLORS).nullable();

// Vzhled čáry – sdílí ho vztahy i spojnice v mapě.
const lineLook = {
  direction: z.enum(LINE_DIRECTIONS),
  lineStyle: z.enum(LINE_STYLES),
  color: mapColorSchema,
};

export const relationSchema = z.object({
  id: idSchema,
  // partOf = "je součástí" – vzniká vložením objektu do zónové karty na mapě.
  type: z.enum(RELATION_TYPES),
  from: entityRefSchema,
  to: entityRefSchema,
  label: z.string(),
  description: z.string(),
  ...lineLook,
});

export const mapNodeSchema = z.object({
  id: idSchema,
  // entity = karta objektu projektu (ref), note = poznámka jen v mapě, boundary = barevná oblast.
  nodeType: z.enum(MAP_NODE_TYPES),
  ref: entityRefSchema.nullable(),
  // Karta objektu, nebo zóna, do které jdou vkládat další objekty (= vztah partOf).
  display: z.enum(NODE_DISPLAYS),
  // Nadpis oblasti / poznámky.
  title: z.string(),
  // Tělo poznámky (markdown).
  text: z.string(),
  x: z.number(),
  y: z.number(),
  // null = automatická velikost
  width: z.number().positive().nullable(),
  height: z.number().positive().nullable(),
  color: mapColorSchema,
});

// Spojnice, která není vztahem v datech – vede z nebo do poznámky či oblasti.
export const mapLinkSchema = z.object({
  id: idSchema,
  sourceNodeId: idSchema,
  targetNodeId: idSchema,
  label: z.string(),
  description: z.string(),
  ...lineLook,
});

export const mapSettingsSchema = z.object({
  showEdgeLabels: z.boolean(),
  snapToGrid: z.boolean(),
  showMinimap: z.boolean(),
});

export const mindMapSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string(),
  nodes: z.array(mapNodeSchema),
  links: z.array(mapLinkSchema),
  settings: mapSettingsSchema,
});

export const assetSchema = z.object({
  id: idSchema,
  fileName: z.string(),
  originalName: z.string(),
  mime: z.string(),
  size: z.number(),
  uploadedAt: z.string(),
});

export const projectMetaSchema = z.object({
  title: z.string(),
  genre: z.string(),
  logline: z.string(),
  tone: z.string(),
  synopsis: z.string(),
  // Plánovaný počet levelů; null = nekonečno (procedurálně generované levely).
  targetLevelCount: z.number().int().min(0).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const projectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string(),
  revision: z.number().int().min(0),
  meta: projectMetaSchema,
  characters: z.array(characterSchema),
  enemyTypes: z.array(enemyTypeSchema),
  places: z.array(placeSchema),
  routes: z.array(routeSchema),
  items: z.array(itemSchema),
  groups: z.array(groupSchema),
  areas: z.array(areaSchema),
  timeline: z.array(timelineEventSchema),
  ideas: z.array(ideaSchema),
  relations: z.array(relationSchema),
  maps: z.array(mindMapSchema),
  assets: z.array(assetSchema),
});

export type EntityKind = z.infer<typeof entityKindSchema>;
export type EntityRef = z.infer<typeof entityRefSchema>;
export type CustomField = z.infer<typeof customFieldSchema>;
export type CharacterRole = (typeof CHARACTER_ROLES)[number];
export type ItemKind = (typeof ITEM_KINDS)[number];
export type IdeaCategory = (typeof IDEA_CATEGORIES)[number];
export type Character = z.infer<typeof characterSchema>;
export type EnemyType = z.infer<typeof enemyTypeSchema>;
export type Place = z.infer<typeof placeSchema>;
export type Route = z.infer<typeof routeSchema>;
export type Item = z.infer<typeof itemSchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupType = (typeof GROUP_TYPES)[number];
export type DialogueLine = z.infer<typeof dialogueLineSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Challenge = z.infer<typeof challengeSchema>;
export type Treasure = z.infer<typeof treasureSchema>;
export type Cutscene = z.infer<typeof cutsceneSchema>;
export type Level = z.infer<typeof levelSchema>;
export type Area = z.infer<typeof areaSchema>;
export type TimelineEvent = z.infer<typeof timelineEventSchema>;
export type Idea = z.infer<typeof ideaSchema>;
export type Relation = z.infer<typeof relationSchema>;
export type MapNode = z.infer<typeof mapNodeSchema>;
export type MapLink = z.infer<typeof mapLinkSchema>;
export type MindMap = z.infer<typeof mindMapSchema>;
export type MapSettings = z.infer<typeof mapSettingsSchema>;
export type MapColor = (typeof MAP_COLORS)[number];
export type LineDirection = (typeof LINE_DIRECTIONS)[number];
export type LineStyle = (typeof LINE_STYLES)[number];
export type MapNodeType = (typeof MAP_NODE_TYPES)[number];
export type Asset = z.infer<typeof assetSchema>;
export type ProjectMeta = z.infer<typeof projectMetaSchema>;
export type Project = z.infer<typeof projectSchema>;

// Objekt se společným základem (jméno, popis, obrázek, vlastní pole…).
export type BaseEntity = Character | EnemyType | Place | Route | Item | Group | Area | Level | Scene | TimelineEvent;

// Krátký přehled projektu pro úvodní obrazovku.
export interface ProjectSummary {
  id: string;
  title: string;
  genre: string;
  logline: string;
  // Nekonečná hra s procedurálně generovanými levely.
  endless: boolean;
  updatedAt: string;
}
