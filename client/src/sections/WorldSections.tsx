// Sekce s jednoduchými objekty světa: postavy, typy nepřátel, místa, trasy, předměty, frakce.
import { useNavigate, useParams } from 'react-router';
import {
  CHARACTER_ROLES,
  GROUP_TYPES,
  ITEM_KINDS,
  createCharacter,
  createEnemyType,
  createGroup,
  createItem,
  createPlace,
  createRoute,
  type Character,
  type EnemyType,
  type EntityRef,
  type Group,
  type GroupType,
  type Item,
  type Project,
  type Route,
} from '../../../shared/src/index.ts';
import { EntityEditor } from '../components/EntityEditor.tsx';
import { EntitySelect } from '../components/EntitySelect.tsx';
import { SelectField, TextArea, TextField } from '../components/Fields.tsx';
import { KindDot } from '../components/KindBadge.tsx';
import { ListDetail } from '../components/ListDetail.tsx';
import { moveItem } from '../components/SortableList.tsx';
import { sectionPath, type SectionId } from '../lib/navigation.ts';
import { patchEntity, useProject, useProjectStore } from '../store/projectStore.ts';

function useSection(section: SectionId) {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  return {
    project,
    itemId,
    listPath: sectionPath(project.id, section),
    itemPath: (id: string) => sectionPath(project.id, section, id),
    open: (id: string) => navigate(sectionPath(project.id, section, id)),
  };
}

type CollectionKey = 'characters' | 'enemyTypes' | 'places' | 'routes' | 'items' | 'groups';

function addTo<K extends CollectionKey>(key: K, entity: Project[K][number]) {
  useProjectStore.getState().update((draft) => {
    (draft[key] as Project[K][number][]).push(entity);
  });
}

function reorder(key: CollectionKey, from: number, to: number) {
  useProjectStore.getState().update((draft) => {
    (draft as Record<CollectionKey, unknown[]>)[key] = moveItem(draft[key] as unknown[], from, to);
  });
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Pomocník pro pole konkrétního druhu – sloučí psaní do jednoho kroku historie.
function fieldSetter<T extends object>(ref: EntityRef) {
  return <K extends keyof T & string>(field: K, value: T[K]) =>
    patchEntity<T>(ref, { [field]: value } as unknown as Partial<T>, `${ref.id}.${field}`);
}

export function CharactersSection() {
  const s = useSection('characters');
  const selected = s.project.characters.find((c) => c.id === s.itemId);
  const groups = new Map(s.project.groups.map((g) => [g.id, g.name]));
  return (
    <ListDetail
      title="Characters"
      intro="Characters are the named people of your story – the hero, the villain, allies and everyone who speaks."
      addLabel="Character"
      items={s.project.characters.map((c) => ({
        id: c.id,
        name: c.name,
        subtitle: [capitalize(c.role), c.groupId ? groups.get(c.groupId) : null].filter(Boolean).join(' · '),
        leading: <KindDot kind="character" />,
      }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const c = createCharacter();
        addTo('characters', c);
        s.open(c.id);
      }}
      onMove={(from, to) => reorder('characters', from, to)}
    >
      {selected && <CharacterDetail character={selected} listPath={s.listPath} />}
    </ListDetail>
  );
}

function CharacterDetail({ character, listPath }: { character: Character; listPath: string }) {
  const ref: EntityRef = { kind: 'character', id: character.id };
  const set = fieldSetter<Character>(ref);
  return (
    <EntityEditor
      key={character.id}
      entityRef={ref}
      entity={character}
      afterDeletePath={listPath}
      descriptionPlaceholder="Who are they? Appearance, personality, backstory…"
      header={
        <div className="grid-2">
          <SelectField
            label="Role in the story"
            value={character.role}
            options={CHARACTER_ROLES.map((r) => ({ value: r, label: capitalize(r) }))}
            onChange={(v) => set('role', v as Character['role'])}
          />
          <EntitySelect label="Group" kind="group" value={character.groupId} onChange={(id) => set('groupId', id)} />
        </div>
      }
    >
      <TextArea
        label="Goal / motivation"
        value={character.goal}
        rows={2}
        placeholder="What do they want, and what stops them?"
        onChange={(v) => set('goal', v)}
      />
    </EntityEditor>
  );
}

export function EnemyTypesSection() {
  const s = useSection('enemies');
  const selected = s.project.enemyTypes.find((c) => c.id === s.itemId);
  return (
    <ListDetail
      title="Enemy types"
      intro="Enemy types are kinds of opponents the player fights many times (e.g. bandit, rifleman). Named bosses belong to Characters."
      addLabel="Enemy type"
      items={s.project.enemyTypes.map((e) => ({
        id: e.id,
        name: e.name,
        subtitle: e.weapon,
        leading: <KindDot kind="enemyType" />,
      }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const e = createEnemyType();
        addTo('enemyTypes', e);
        s.open(e.id);
      }}
      onMove={(from, to) => reorder('enemyTypes', from, to)}
    >
      {selected && <EnemyTypeDetail enemy={selected} listPath={s.listPath} />}
    </ListDetail>
  );
}

function EnemyTypeDetail({ enemy, listPath }: { enemy: EnemyType; listPath: string }) {
  const ref: EntityRef = { kind: 'enemyType', id: enemy.id };
  const set = fieldSetter<EnemyType>(ref);
  return (
    <EntityEditor
      key={enemy.id}
      entityRef={ref}
      entity={enemy}
      afterDeletePath={listPath}
      descriptionPlaceholder="How do they look? Where do they appear?"
      header={
        <div className="grid-2">
          <TextField label="Weapon" value={enemy.weapon} placeholder="e.g. revolver" onChange={(v) => set('weapon', v)} />
          <EntitySelect label="Group" kind="group" value={enemy.groupId} onChange={(id) => set('groupId', id)} />
        </div>
      }
    >
      <TextArea
        label="Behavior"
        value={enemy.behavior}
        rows={3}
        placeholder="How do they fight? Do they patrol, jump, shoot from distance, flee?"
        onChange={(v) => set('behavior', v)}
      />
    </EntityEditor>
  );
}

export function PlacesSection() {
  const s = useSection('places');
  const selected = s.project.places.find((c) => c.id === s.itemId);
  return (
    <ListDetail
      title="Places"
      intro="Places are locations of your world – towns, mines, canyons, hideouts. Connect them with Routes."
      addLabel="Place"
      items={s.project.places.map((p) => ({ id: p.id, name: p.name, leading: <KindDot kind="place" /> }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const p = createPlace();
        addTo('places', p);
        s.open(p.id);
      }}
      onMove={(from, to) => reorder('places', from, to)}
    >
      {selected && (
        <EntityEditor
          key={selected.id}
          entityRef={{ kind: 'place', id: selected.id }}
          entity={selected}
          afterDeletePath={s.listPath}
          descriptionPlaceholder="What does it look like, sound like, smell like? Who lives here?"
        />
      )}
    </ListDetail>
  );
}

export function RoutesSection() {
  const s = useSection('routes');
  const selected = s.project.routes.find((c) => c.id === s.itemId);
  const placeName = (id: string | null) => s.project.places.find((p) => p.id === id)?.name ?? '?';
  return (
    <ListDetail
      title="Routes"
      intro="Routes are ways between two places – a railway, a canyon path, a secret tunnel."
      addLabel="Route"
      items={s.project.routes.map((r) => ({
        id: r.id,
        name: r.name,
        subtitle: `${placeName(r.fromPlaceId)} → ${placeName(r.toPlaceId)}`,
        leading: <KindDot kind="route" />,
      }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const r = createRoute();
        addTo('routes', r);
        s.open(r.id);
      }}
      onMove={(from, to) => reorder('routes', from, to)}
    >
      {selected && <RouteDetail route={selected} listPath={s.listPath} />}
    </ListDetail>
  );
}

function RouteDetail({ route, listPath }: { route: Route; listPath: string }) {
  const ref: EntityRef = { kind: 'route', id: route.id };
  const set = fieldSetter<Route>(ref);
  return (
    <EntityEditor
      key={route.id}
      entityRef={ref}
      entity={route}
      afterDeletePath={listPath}
      descriptionPlaceholder="What is the way like?"
      header={
        <div className="grid-2">
          <EntitySelect label="From" kind="place" value={route.fromPlaceId} onChange={(id) => set('fromPlaceId', id)} />
          <EntitySelect label="To" kind="place" value={route.toPlaceId} onChange={(id) => set('toPlaceId', id)} />
        </div>
      }
    >
      <TextArea
        label="Travel notes"
        value={route.travelNotes}
        rows={3}
        placeholder="How long does it take? Dangers, obstacles, who guards it?"
        onChange={(v) => set('travelNotes', v)}
      />
    </EntityEditor>
  );
}

export function ItemsSection() {
  const s = useSection('items');
  const selected = s.project.items.find((c) => c.id === s.itemId);
  return (
    <ListDetail
      title="Items"
      intro="Items are important things – weapons, keys, artifacts, treasures the story revolves around."
      addLabel="Item"
      items={s.project.items.map((i) => ({
        id: i.id,
        name: i.name,
        subtitle: capitalize(i.kind),
        leading: <KindDot kind="item" />,
      }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const i = createItem();
        addTo('items', i);
        s.open(i.id);
      }}
      onMove={(from, to) => reorder('items', from, to)}
    >
      {selected && (
        <EntityEditor
          key={selected.id}
          entityRef={{ kind: 'item', id: selected.id }}
          entity={selected}
          afterDeletePath={s.listPath}
          descriptionPlaceholder="What is it, what does it do, why does it matter?"
          header={
            <SelectField
              label="Kind"
              value={selected.kind}
              options={ITEM_KINDS.map((k) => ({ value: k, label: capitalize(k) }))}
              onChange={(v) => fieldSetter<Item>({ kind: 'item', id: selected.id })('kind', v as Item['kind'])}
            />
          }
        />
      )}
    </ListDetail>
  );
}

export const GROUP_TYPE_LABELS: Record<GroupType, string> = {
  family: 'Family',
  crime: 'Crime family / gang',
  political: 'Political party',
  company: 'Company',
  guild: 'Guild / order',
  military: 'Military / militia',
  religious: 'Religious group',
  other: 'Other',
};

export function GroupsSection() {
  const s = useSection('groups');
  const selected = s.project.groups.find((c) => c.id === s.itemId);
  const members = (id: string) =>
    s.project.characters.filter((c) => c.groupId === id).length +
    s.project.enemyTypes.filter((e) => e.groupId === id).length;
  return (
    <ListDetail
      title="Groups"
      intro="Groups are organized groups of people – a family, a mafia family or gang, a political party, a company, a guild. Characters and enemy types can be members."
      addLabel="Group"
      items={s.project.groups.map((g) => ({
        id: g.id,
        name: g.name,
        subtitle: `${GROUP_TYPE_LABELS[g.groupType]} · ${members(g.id)} members`,
        leading: <KindDot kind="group" />,
      }))}
      selectedId={selected?.id}
      itemPath={s.itemPath}
      onAdd={() => {
        const g = createGroup();
        addTo('groups', g);
        s.open(g.id);
      }}
      onMove={(from, to) => reorder('groups', from, to)}
    >
      {selected && <GroupDetail group={selected} listPath={s.listPath} />}
    </ListDetail>
  );
}

function GroupDetail({ group, listPath }: { group: Group; listPath: string }) {
  const project = useProject();
  const ref: EntityRef = { kind: 'group', id: group.id };
  const memberNames = [
    ...project.characters.filter((c) => c.groupId === group.id).map((c) => c.name || '(unnamed)'),
    ...project.enemyTypes.filter((e) => e.groupId === group.id).map((e) => `${e.name || '(unnamed)'} (enemy type)`),
  ];
  return (
    <EntityEditor
      key={group.id}
      entityRef={ref}
      entity={group}
      afterDeletePath={listPath}
      descriptionPlaceholder="Who are they, what do they want, who leads them? How do you join – or leave?"
      header={
        <SelectField
          label="Type of group"
          value={group.groupType}
          options={GROUP_TYPES.map((t) => ({ value: t, label: GROUP_TYPE_LABELS[t] }))}
          onChange={(v) => fieldSetter<Group>(ref)('groupType', v as GroupType)}
        />
      }
    >
      <div className="field">
        <span className="label">Members</span>
        {memberNames.length === 0 ? (
          <span className="muted small">Nobody yet – pick this group in a character or enemy type.</span>
        ) : (
          <span>{memberNames.join(', ')}</span>
        )}
      </div>
    </EntityEditor>
  );
}
