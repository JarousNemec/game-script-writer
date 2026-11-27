// Převod starších verzí project.json na aktuální. Zatím existuje jen verze 1;
// při změně schématu sem přibude krok vN → vN+1 a zvýší se SCHEMA_VERSION.
import { SCHEMA_VERSION, projectSchema, type Project } from './schema.ts';

export class ProjectFormatError extends Error {}

export function migrateProject(raw: unknown): Project {
  if (typeof raw !== 'object' || raw === null) throw new ProjectFormatError('Project file is not a JSON object.');
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== 'number') throw new ProjectFormatError('Project file has no schemaVersion.');
  if (version > SCHEMA_VERSION) {
    throw new ProjectFormatError(`Project was saved by a newer version of the app (schema ${version}).`);
  }
  const result = projectSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ProjectFormatError(`Invalid project file at "${issue?.path.join('.')}": ${issue?.message}`);
  }
  return result.data;
}
