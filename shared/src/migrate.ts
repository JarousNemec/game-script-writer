// Převod starších verzí project.json na aktuální. Každý krok vN → vN+1 doplní nová pole
// výchozími hodnotami; teprve výsledek se validuje schématem.
import { SCHEMA_VERSION, projectSchema, type Project } from './schema.ts';

export class ProjectFormatError extends Error {}

type Json = Record<string, unknown>;

const asArray = (value: unknown): Json[] => (Array.isArray(value) ? (value as Json[]) : []);

// v1 → v2: mapy po vzoru ER diagramů (typy uzlů, zóny, oblasti, vzhled čar, nastavení mapy).
function v1ToV2(project: Json): Json {
  const relations = asArray(project.relations).map((r) => ({
    type: 'normal',
    direction: 'forward',
    lineStyle: 'straight',
    color: null,
    ...r,
  }));
  const maps = asArray(project.maps).map((m) => ({
    settings: { showEdgeLabels: true, snapToGrid: false, showMinimap: false },
    ...m,
    nodes: asArray(m.nodes).map((n) => ({
      nodeType: n.ref ? 'entity' : 'note',
      display: 'card',
      title: '',
      width: null,
      height: null,
      color: null,
      ...n,
    })),
    // Staré spojnice s poznámkami neměly šipku.
    links: asArray(m.links).map((l) => ({
      description: '',
      direction: 'none',
      lineStyle: 'straight',
      color: null,
      ...l,
    })),
  }));
  return { ...project, relations, maps, schemaVersion: 2 };
}

// v2 → v3: "faction" se přejmenovalo na "group" (organizovaná skupina) a dostalo typ skupiny.
function v2ToV3(project: Json): Json {
  const renameRef = (ref: unknown) =>
    ref && typeof ref === 'object' && (ref as Json).kind === 'faction' ? { ...(ref as Json), kind: 'group' } : ref;
  const renameMember = (e: Json) => {
    const { factionId, ...rest } = e;
    return { ...rest, groupId: factionId ?? rest.groupId ?? null };
  };
  const { factions, ...rest } = project;
  return {
    ...rest,
    groups: asArray(factions).map((g) => ({ groupType: 'other', ...g })),
    characters: asArray(project.characters).map(renameMember),
    enemyTypes: asArray(project.enemyTypes).map(renameMember),
    relations: asArray(project.relations).map((r) => ({ ...r, from: renameRef(r.from), to: renameRef(r.to) })),
    maps: asArray(project.maps).map((m) => ({
      ...m,
      nodes: asArray(m.nodes).map((n) => ({ ...n, ref: renameRef(n.ref) })),
    })),
    schemaVersion: 3,
  };
}

const STEPS: Record<number, (project: Json) => Json> = {
  1: v1ToV2,
  2: v2ToV3,
};

export function migrateProject(raw: unknown): Project {
  if (typeof raw !== 'object' || raw === null) throw new ProjectFormatError('Project file is not a JSON object.');
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== 'number') throw new ProjectFormatError('Project file has no schemaVersion.');
  if (version > SCHEMA_VERSION) {
    throw new ProjectFormatError(`Project was saved by a newer version of the app (schema ${version}).`);
  }
  let data = raw as Json;
  for (let v = version; v < SCHEMA_VERSION; v++) {
    const step = STEPS[v];
    if (!step) throw new ProjectFormatError(`No migration from schema version ${v}.`);
    data = step(data);
  }
  const result = projectSchema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ProjectFormatError(`Invalid project file at "${issue?.path.join('.')}": ${issue?.message}`);
  }
  return result.data;
}
