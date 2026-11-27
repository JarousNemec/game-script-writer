import { describe, expect, it } from 'vitest';
import {
  createArea,
  createCharacter,
  createDialogueLine,
  createEmptyProject,
  createLevel,
  createMindMap,
  createPlace,
  createRelation,
  createScene,
  newId,
} from './factory.ts';
import { migrateProject } from './migrate.ts';
import { findUsages, removeAsset, removeEntity } from './references.ts';
import { slugify } from './slug.ts';
import { draftFromInput, emptyWizardInput, parseListLines, projectFromWizard } from './wizard.ts';

describe('parseListLines', () => {
  it('splits name and description on dash or colon', () => {
    expect(parseListLines('Jack - old friend, bandit\nRosa: sheriff\nJean-Luc')).toEqual([
      { name: 'Jack', description: 'old friend, bandit' },
      { name: 'Rosa', description: 'sheriff' },
      { name: 'Jean-Luc', description: '' },
    ]);
  });

  it('skips empty lines, bullets and duplicates', () => {
    expect(parseListLines('\n- Jack\n  \n* jack - again\n1. Hex – villain\n')).toEqual([
      { name: 'Jack', description: '' },
      { name: 'Hex', description: 'villain' },
    ]);
  });
});

describe('wizard', () => {
  it('builds characters, places, levels, relation and overview map', () => {
    const input = {
      ...emptyWizardInput(),
      title: 'Cactus McCoy 4',
      heroName: 'McCoy',
      villainName: 'Hex',
      otherCharacters: 'Jack - imposter\nMcCoy - duplicate of hero',
      mainPlaceName: 'Desert',
      otherPlaces: 'Mine\nDesert',
      levelCount: 3,
    };
    const draft = draftFromInput(input);
    expect(draft.characters.map((c) => c.name)).toEqual(['McCoy', 'Hex', 'Jack']);
    expect(draft.places.map((p) => p.name)).toEqual(['Desert', 'Mine']);

    const project = projectFromWizard(input, draft, '2026-01-01T00:00:00.000Z');
    expect(project.areas).toHaveLength(1);
    expect(project.areas[0]?.name).toBe('Desert');
    expect(project.areas[0]?.levels).toHaveLength(3);
    expect(project.relations.map((r) => r.label)).toEqual(['nemesis', 'starts in']);
    expect(project.maps[0]?.nodes).toHaveLength(3);
    expect(() => migrateProject(project)).not.toThrow();
  });

  it('respects excluded draft items', () => {
    const input = { ...emptyWizardInput(), title: 'X', heroName: 'A', levelCount: 0 };
    const draft = draftFromInput(input);
    draft.characters[0]!.include = false;
    const project = projectFromWizard(input, draft);
    expect(project.characters).toHaveLength(0);
    expect(project.areas).toHaveLength(0);
    expect(project.maps).toHaveLength(0);
  });
});

function sampleProject() {
  const project = createEmptyProject('Test');
  const hero = createCharacter('Hero');
  const place = createPlace('Town');
  const scene = createScene('Showdown');
  scene.placeId = place.id;
  scene.characterIds = [hero.id];
  scene.dialogue = [createDialogueLine(hero.id)];
  const level = createLevel('Level 1');
  level.bossRef = { kind: 'character', id: hero.id };
  level.scenes = [scene];
  const area = createArea('Area');
  area.placeId = place.id;
  area.levels = [level];
  const map = createMindMap();
  map.nodes = [
    { id: newId(), ref: { kind: 'character', id: hero.id }, text: '', x: 0, y: 0 },
    { id: newId(), ref: { kind: 'scene', id: scene.id }, text: '', x: 0, y: 0 },
  ];
  map.links = [{ id: newId(), sourceNodeId: map.nodes[0]!.id, targetNodeId: map.nodes[1]!.id, label: '' }];
  project.characters.push(hero);
  project.places.push(place);
  project.areas.push(area);
  project.maps.push(map);
  project.relations.push(createRelation({ kind: 'character', id: hero.id }, { kind: 'place', id: place.id }, 'lives in'));
  project.timeline.push({
    id: newId(), name: 'Event', description: '', notes: '', imageAssetId: null, customFields: [],
    timeLabel: '', sceneIds: [scene.id], characterIds: [hero.id], placeId: place.id,
  });
  return { project, hero, place, scene, level, area };
}

describe('endless game', () => {
  it('stores null as planned levels and creates one generated level', () => {
    const input = { ...emptyWizardInput(), title: 'Rogue', endless: true, levelCount: 7 };
    const project = projectFromWizard(input, draftFromInput(input));
    expect(project.meta.targetLevelCount).toBeNull();
    expect(project.areas[0]?.levels.map((l) => l.name)).toEqual(['Generated level']);
    expect(project.areas[0]?.levels[0]?.gameplayNotes).toContain('generated');
    expect(() => migrateProject(project)).not.toThrow();
  });
});

describe('references', () => {
  it('finds all usages of a character', () => {
    const { project, hero } = sampleProject();
    const labels = findUsages(project, hero.id).map((u) => u.label);
    expect(labels).toHaveLength(6);
    expect(labels.some((l) => l.includes('boss'))).toBe(true);
    expect(labels.some((l) => l.includes('dialogue'))).toBe(true);
  });

  it('removing a character cleans every reference', () => {
    const { project, hero } = sampleProject();
    const next = removeEntity(project, { kind: 'character', id: hero.id });
    expect(next.characters).toHaveLength(0);
    expect(findUsages(next, hero.id)).toEqual([]);
    expect(next.areas[0]?.levels[0]?.scenes[0]?.dialogue[0]?.speakerId).toBeNull();
    expect(next.maps[0]?.nodes).toHaveLength(1);
    expect(next.maps[0]?.links).toHaveLength(0);
    // původní projekt zůstal netknutý
    expect(project.characters).toHaveLength(1);
  });

  it('removing an area cascades to nested scenes', () => {
    const { project, area, scene } = sampleProject();
    const next = removeEntity(project, { kind: 'area', id: area.id });
    expect(next.areas).toHaveLength(0);
    expect(next.timeline[0]?.sceneIds).toEqual([]);
    expect(findUsages(next, scene.id)).toEqual([]);
  });

  it('removing an asset clears images', () => {
    const { project, hero } = sampleProject();
    project.characters[0]!.imageAssetId = 'asset1';
    expect(findUsages(project, 'asset1')).toHaveLength(1);
    const next = removeAsset(project, 'asset1');
    expect(next.characters.find((c) => c.id === hero.id)?.imageAssetId).toBeNull();
  });
});

describe('slugify', () => {
  it('produces safe folder names', () => {
    expect(slugify('Cactus McCoy 4: Návrat!')).toBe('cactus-mccoy-4-navrat');
    expect(slugify('***')).toBe('project');
  });
});
