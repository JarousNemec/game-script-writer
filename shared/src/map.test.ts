import { describe, expect, it } from 'vitest';
import { createCharacter, createEmptyProject, createMapNode, createMindMap, createPlace, createRelation } from './factory.ts';
import { alignNodes, containerOf, descendants, distributeNodes, nestedPartOfIds, reconcilePartOf } from './mapLayout.ts';
import { applyFormat } from './markdownFormat.ts';
import { migrateProject } from './migrate.ts';
import type { MapNode } from './schema.ts';

function zone(node: MapNode, x: number, y: number, width: number, height: number): MapNode {
  return { ...node, display: 'zone', x, y, width, height };
}

function setup() {
  const project = createEmptyProject('T');
  const town = createPlace('Town');
  const saloon = createPlace('Saloon');
  const jack = createCharacter('Jack');
  project.places.push(town, saloon);
  project.characters.push(jack);
  const map = createMindMap();
  const townNode = zone(createMapNode('entity', { x: 0, y: 0 }, { kind: 'place', id: town.id }), 0, 0, 600, 400);
  const area = { ...createMapNode('boundary', { x: 20, y: 40 }), width: 300, height: 250 };
  const saloonNode = createMapNode('entity', { x: 40, y: 80 }, { kind: 'place', id: saloon.id });
  const jackNode = createMapNode('entity', { x: 900, y: 0 }, { kind: 'character', id: jack.id });
  map.nodes = [townNode, area, saloonNode, jackNode];
  project.maps.push(map);
  return { project, map, town, saloon, jack, townNode, area, saloonNode, jackNode };
}

describe('containment', () => {
  it('finds the smallest container and nested descendants', () => {
    const { map, townNode, area, saloonNode, jackNode } = setup();
    expect(containerOf(map, saloonNode.id)?.id).toBe(area.id);
    expect(containerOf(map, area.id)?.id).toBe(townNode.id);
    expect(containerOf(map, jackNode.id)).toBeUndefined();
    expect(descendants(map, townNode.id).sort()).toEqual([area.id, saloonNode.id].sort());
  });

  it('creates part-of through boundaries and removes it when moved out', () => {
    const { project, map, town, saloon, saloonNode } = setup();
    const first = reconcilePartOf(project, map.id);
    expect(first.added).toEqual([{ child: { kind: 'place', id: saloon.id }, parent: { kind: 'place', id: town.id } }]);
    const rel = first.project.relations.find((r) => r.type === 'partOf');
    expect(rel?.label).toBe('part of');
    expect(nestedPartOfIds(first.project, first.project.maps[0]!).has(rel!.id)).toBe(true);
    // Znovu nic nepřidá.
    expect(reconcilePartOf(first.project, map.id).added).toHaveLength(0);

    const moved = structuredClone(first.project);
    moved.maps[0]!.nodes.find((n) => n.id === saloonNode.id)!.x = 2000;
    const second = reconcilePartOf(moved, map.id);
    expect(second.removed).toHaveLength(1);
    expect(second.project.relations.filter((r) => r.type === 'partOf')).toHaveLength(0);
  });

  it('keeps part-of when the zone is switched back to a card', () => {
    const { project, map, townNode } = setup();
    const first = reconcilePartOf(project, map.id).project;
    const asCard = structuredClone(first);
    asCard.maps[0]!.nodes.find((n) => n.id === townNode.id)!.display = 'card';
    const result = reconcilePartOf(asCard, map.id);
    expect(result.removed).toHaveLength(0);
    expect(result.project.relations.filter((r) => r.type === 'partOf')).toHaveLength(1);
  });
});

describe('align and distribute', () => {
  const items = [
    { id: 'a', x: 0, y: 0, width: 100, height: 50 },
    { id: 'b', x: 300, y: 40, width: 50, height: 50 },
    { id: 'c', x: 100, y: 100, width: 100, height: 50 },
  ];
  it('aligns left and middle', () => {
    expect(alignNodes(items, 'left').get('b')).toEqual({ x: 0, y: 40 });
    expect(alignNodes(items, 'middle').get('a')).toEqual({ x: 0, y: 50 });
  });
  it('distributes with equal gaps', () => {
    const result = distributeNodes(items, 'horizontal');
    expect(result.get('a')?.x).toBe(0);
    expect(result.get('c')?.x).toBe(150);
    expect(result.get('b')?.x).toBe(300);
  });
});

describe('applyFormat', () => {
  it('wraps the selection in bold', () => {
    expect(applyFormat('hello world', 6, 11, 'bold')).toEqual({ text: 'hello **world**', selectionStart: 8, selectionEnd: 13 });
  });
  it('prefixes all selected lines and toggles back', () => {
    const on = applyFormat('a\nb', 0, 3, 'checklist');
    expect(on.text).toBe('- [ ] a\n- [ ] b');
    expect(applyFormat(on.text, 0, on.text.length, 'checklist').text).toBe('a\nb');
    expect(applyFormat('- a\n- b', 0, 7, 'numbered').text).toBe('1. a\n2. b');
  });
});

describe('migration v1 → v2', () => {
  it('fills new map and relation fields', () => {
    const { groups: _groups, ...empty } = createEmptyProject('Old');
    const v1 = {
      ...empty,
      factions: [],
      schemaVersion: 1,
      relations: [{ id: 'r1', from: { kind: 'character', id: 'a' }, to: { kind: 'place', id: 'b' }, label: 'x', description: '' }],
      maps: [
        {
          id: 'm1',
          name: 'Map',
          description: '',
          nodes: [
            { id: 'n1', ref: { kind: 'character', id: 'a' }, text: '', x: 1, y: 2 },
            { id: 'n2', ref: null, text: 'note', x: 3, y: 4 },
          ],
          links: [{ id: 'l1', sourceNodeId: 'n1', targetNodeId: 'n2', label: '' }],
        },
      ],
    };
    const p = migrateProject(v1);
    expect(p.schemaVersion).toBe(3);
    expect(p.relations[0]).toMatchObject({ type: 'normal', direction: 'forward', lineStyle: 'straight', color: null });
    expect(p.maps[0]!.nodes.map((n) => n.nodeType)).toEqual(['entity', 'note']);
    expect(p.maps[0]!.links[0]).toMatchObject({ direction: 'none', description: '' });
    expect(p.maps[0]!.settings.showEdgeLabels).toBe(true);
  });
});

describe('migration v2 → v3', () => {
  it('renames factions to groups everywhere', () => {
    const { groups: _groups, ...empty } = createEmptyProject('Old');
    const hero = { ...createCharacter('Hero'), groupId: undefined, factionId: 'f1' };
    const v2 = {
      ...empty,
      schemaVersion: 2,
      factions: [{ id: 'f1', name: 'Hatfields', description: '', notes: '', imageAssetId: null, customFields: [] }],
      characters: [hero],
      relations: [{ ...createRelation({ kind: 'character', id: hero.id }, { kind: 'faction' as never, id: 'f1' }, 'leads') }],
      maps: [{ ...createMindMap(), nodes: [{ ...createMapNode('entity', { x: 0, y: 0 }), ref: { kind: 'faction', id: 'f1' } }] }],
    };
    const p = migrateProject(v2);
    expect(p.groups).toEqual([expect.objectContaining({ id: 'f1', name: 'Hatfields', groupType: 'other' })]);
    expect(p.characters[0]?.groupId).toBe('f1');
    expect('factionId' in p.characters[0]!).toBe(false);
    expect(p.relations[0]?.to.kind).toBe('group');
    expect(p.maps[0]?.nodes[0]?.ref?.kind).toBe('group');
  });
});
