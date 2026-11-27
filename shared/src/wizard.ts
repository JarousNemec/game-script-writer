// Úvodní průvodce: z vyplněných polí sestaví návrh (draft), který si uživatel v náhledu
// upraví, a z návrhu pak celý nový projekt. Žádná AI, jen rozdělení textu na řádky.
import {
  createArea,
  createCharacter,
  createEmptyProject,
  createLevel,
  createMindMap,
  createPlace,
  createRelation,
  newId,
} from './factory.ts';
import type { CharacterRole, EntityRef, MapNode, Project } from './schema.ts';

export const GENRES = [
  'Platformer',
  'Action / beat \'em up',
  'Adventure',
  'RPG',
  'Puzzle',
  'Shooter',
  'Visual novel',
  'Other',
];

export const TONES = ['Light-hearted', 'Humorous', 'Adventurous', 'Serious', 'Dark', 'Mysterious'];

export interface WizardInput {
  title: string;
  genre: string;
  logline: string;
  tone: string;
  levelCount: number;
  // Nekonečná hra s procedurálně generovanými levely (levelCount se pak nepoužije).
  endless: boolean;
  heroName: string;
  heroDescription: string;
  heroGoal: string;
  villainName: string;
  villainDescription: string;
  villainGoal: string;
  otherCharacters: string;
  mainPlaceName: string;
  mainPlaceDescription: string;
  otherPlaces: string;
}

export function emptyWizardInput(): WizardInput {
  return {
    title: '',
    genre: '',
    logline: '',
    tone: '',
    levelCount: 5,
    endless: false,
    heroName: '',
    heroDescription: '',
    heroGoal: '',
    villainName: '',
    villainDescription: '',
    villainGoal: '',
    otherCharacters: '',
    mainPlaceName: '',
    mainPlaceDescription: '',
    otherPlaces: '',
  };
}

export interface DraftCharacter {
  key: string;
  include: boolean;
  name: string;
  description: string;
  goal: string;
  role: CharacterRole;
}

export interface DraftPlace {
  key: string;
  include: boolean;
  name: string;
  description: string;
  isMain: boolean;
}

export interface WizardDraft {
  characters: DraftCharacter[];
  places: DraftPlace[];
  levelCount: number;
  endless: boolean;
}

export interface ParsedLine {
  name: string;
  description: string;
}

// Oddělovač jména a popisu: pomlčka s mezerami kolem (aby "Jean-Luc" zůstal celý) nebo dvojtečka.
const LINE_PATTERN = /^(.+?)(?:\s+[-–—]\s+|\s*:\s*)(.*)$/;

// "Jack - old friend, bandit" → { name: "Jack", description: "old friend, bandit" }.
// Prázdné řádky a duplicitní jména (bez ohledu na velikost písmen) se zahodí.
export function parseListLines(text: string): ParsedLine[] {
  const seen = new Set<string>();
  const result: ParsedLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
    if (!line) continue;
    const match = LINE_PATTERN.exec(line);
    const name = (match ? match[1] : line).trim();
    const description = (match ? match[2] : '').trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    result.push({ name, description });
  }
  return result;
}

export function draftFromInput(input: WizardInput): WizardDraft {
  const characters: DraftCharacter[] = [];
  const places: DraftPlace[] = [];
  const takenNames = new Set<string>();
  const take = (name: string) => {
    const key = name.trim().toLowerCase();
    if (!key || takenNames.has(key)) return false;
    takenNames.add(key);
    return true;
  };

  if (take(input.heroName)) {
    characters.push({
      key: newId(),
      include: true,
      name: input.heroName.trim(),
      description: input.heroDescription.trim(),
      goal: input.heroGoal.trim(),
      role: 'hero',
    });
  }
  if (take(input.villainName)) {
    characters.push({
      key: newId(),
      include: true,
      name: input.villainName.trim(),
      description: input.villainDescription.trim(),
      goal: input.villainGoal.trim(),
      role: 'villain',
    });
  }
  for (const line of parseListLines(input.otherCharacters)) {
    if (!take(line.name)) continue;
    characters.push({ key: newId(), include: true, name: line.name, description: line.description, goal: '', role: 'other' });
  }

  const takenPlaces = new Set<string>();
  const mainPlace = input.mainPlaceName.trim();
  if (mainPlace) {
    takenPlaces.add(mainPlace.toLowerCase());
    places.push({ key: newId(), include: true, name: mainPlace, description: input.mainPlaceDescription.trim(), isMain: true });
  }
  for (const line of parseListLines(input.otherPlaces)) {
    if (takenPlaces.has(line.name.toLowerCase())) continue;
    takenPlaces.add(line.name.toLowerCase());
    places.push({ key: newId(), include: true, name: line.name, description: line.description, isMain: false });
  }

  return { characters, places, levelCount: clampLevelCount(input.levelCount), endless: input.endless };
}

export const GENERATED_LEVEL_NOTES = [
  'How is the level generated?',
  '- Building blocks (rooms, chunks, set pieces):',
  '- What changes on every run:',
  '- What always stays the same:',
  '- How the difficulty grows:',
  '- Where story moments, bosses or rewards appear:',
].join('\n');

export function clampLevelCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.min(30, Math.round(count)));
}

export function projectFromWizard(input: WizardInput, draft: WizardDraft, now = new Date().toISOString()): Project {
  const project = createEmptyProject(input.title.trim() || 'Untitled game', now);
  project.meta.genre = input.genre.trim();
  project.meta.logline = input.logline.trim();
  project.meta.tone = input.tone.trim();
  project.meta.targetLevelCount = draft.endless ? null : clampLevelCount(draft.levelCount);

  const mapRefs: EntityRef[] = [];
  let heroId: string | null = null;
  let villainId: string | null = null;

  for (const d of draft.characters) {
    if (!d.include || !d.name.trim()) continue;
    const character = createCharacter(d.name.trim());
    character.description = d.description;
    character.goal = d.goal;
    character.role = d.role;
    project.characters.push(character);
    if (d.role === 'hero' && !heroId) heroId = character.id;
    if (d.role === 'villain' && !villainId) villainId = character.id;
    if (d.role === 'hero' || d.role === 'villain') mapRefs.push({ kind: 'character', id: character.id });
  }

  let mainPlaceId: string | null = null;
  for (const d of draft.places) {
    if (!d.include || !d.name.trim()) continue;
    const place = createPlace(d.name.trim());
    place.description = d.description;
    project.places.push(place);
    if (d.isMain && !mainPlaceId) {
      mainPlaceId = place.id;
      mapRefs.push({ kind: 'place', id: place.id });
    }
  }

  const levelCount = draft.endless ? 1 : clampLevelCount(draft.levelCount);
  if (levelCount > 0) {
    const mainPlace = project.places.find((p) => p.id === mainPlaceId);
    const area = createArea(mainPlace ? mainPlace.name : 'Area 1');
    area.placeId = mainPlaceId;
    if (draft.endless) {
      // Jeden "šablonový" level, ve kterém se popíší pravidla generování.
      const level = createLevel('Generated level');
      level.description = 'The procedurally generated level the player plays again and again.';
      level.gameplayNotes = GENERATED_LEVEL_NOTES;
      area.levels.push(level);
    } else {
      for (let i = 1; i <= levelCount; i++) area.levels.push(createLevel(`Level ${i}`));
    }
    project.areas.push(area);
  }

  if (heroId && villainId) {
    project.relations.push(
      createRelation(
        { kind: 'character', id: heroId },
        { kind: 'character', id: villainId },
        'nemesis',
        'The main conflict of the story. Describe why they are enemies and what is at stake.',
      ),
    );
  }
  if (heroId && mainPlaceId) {
    project.relations.push(
      createRelation({ kind: 'character', id: heroId }, { kind: 'place', id: mainPlaceId }, 'starts in', ''),
    );
  }

  if (mapRefs.length > 0) {
    const map = createMindMap('Overview');
    map.description = 'Main characters and places. Drag more objects here from the left panel.';
    map.nodes = mapRefs.map((ref, index): MapNode => {
      // Uzly do kruhu, ať se hned nepřekrývají.
      const angle = (index / mapRefs.length) * Math.PI * 2 - Math.PI / 2;
      return { id: newId(), ref, text: '', x: Math.round(Math.cos(angle) * 220), y: Math.round(Math.sin(angle) * 160) };
    });
    project.maps.push(map);
  }

  return project;
}
