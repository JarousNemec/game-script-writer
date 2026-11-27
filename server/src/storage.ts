// Práce s diskem: složka projektu = <projectsDir>/<id>/ s project.json, zálohou a assets/.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  PROJECT_ID_PATTERN,
  migrateProject,
  slugify,
  type Project,
  type ProjectSummary,
} from '../../shared/src/index.ts';
import { config } from './config.ts';

const PROJECT_FILE = 'project.json';
const BACKUP_FILE = 'project.json.bak';
export const ASSETS_DIR = 'assets';
const TRASH_DIR = '.trash';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function assertProjectId(id: string): void {
  if (!PROJECT_ID_PATTERN.test(id)) throw new HttpError(400, 'Invalid project id.');
}

export function projectDir(id: string): string {
  assertProjectId(id);
  return path.join(config.projectsDir, id);
}

export function assetsDir(id: string): string {
  return path.join(projectDir(id), ASSETS_DIR);
}

// Zápisy do jednoho projektu jdou za sebou, aby se dvě uložení nepřekryla.
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  locks.set(id, next);
  return next.finally(() => {
    if (locks.get(id) === next) locks.delete(id);
  });
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

// Atomický zápis: nejdřív dočasný soubor, pak přejmenování přes původní.
async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  await fs.rename(tmp, file);
}

export async function ensureProjectsDir(): Promise<void> {
  await fs.mkdir(config.projectsDir, { recursive: true });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  await ensureProjectsDir();
  const entries = await fs.readdir(config.projectsDir, { withFileTypes: true });
  const summaries: ProjectSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !PROJECT_ID_PATTERN.test(entry.name)) continue;
    try {
      const project = await readProject(entry.name);
      summaries.push({
        id: entry.name,
        title: project.meta.title,
        genre: project.meta.genre,
        logline: project.meta.logline,
        endless: project.meta.targetLevelCount === null,
        updatedAt: project.meta.updatedAt,
      });
    } catch (error) {
      // Rozbitý nebo cizí adresář jen přeskočíme, ať nezablokuje celý seznam.
      console.warn(`Skipping "${entry.name}": ${(error as Error).message}`);
    }
  }
  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function readProject(id: string): Promise<Project> {
  const file = path.join(projectDir(id), PROJECT_FILE);
  let text: string;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    throw new HttpError(404, `Project "${id}" not found.`);
  }
  const project = migrateProject(JSON.parse(text));
  // Id je vždy název složky, i kdyby někdo složku ručně přejmenoval.
  return { ...project, id };
}

export async function createProject(input: Project): Promise<Project> {
  await ensureProjectsDir();
  const base = slugify(input.meta.title);
  let id = base;
  for (let n = 2; await exists(path.join(config.projectsDir, id)); n++) id = `${base}-${n}`;
  const project: Project = { ...input, id, revision: 1 };
  const dir = projectDir(id);
  await fs.mkdir(path.join(dir, ASSETS_DIR), { recursive: true });
  await writeJsonAtomic(path.join(dir, PROJECT_FILE), project);
  return project;
}

// Uloží projekt, pokud klient vychází z aktuální revize; jinak 409 (např. druhá záložka).
export function saveProject(id: string, incoming: Project): Promise<Project> {
  return withLock(id, async () => {
    const current = await readProject(id);
    if (incoming.revision !== current.revision) {
      throw new HttpError(409, 'The project was changed elsewhere (another tab?). Reload to continue.');
    }
    const dir = projectDir(id);
    const file = path.join(dir, PROJECT_FILE);
    await fs.copyFile(file, path.join(dir, BACKUP_FILE));
    const saved: Project = {
      ...incoming,
      id,
      revision: current.revision + 1,
      meta: { ...incoming.meta, updatedAt: new Date().toISOString() },
    };
    await writeJsonAtomic(file, saved);
    return saved;
  });
}

// Soubor se nemaže natrvalo, jen se přesune do assets/.trash (dá se ručně vrátit).
export async function trashAsset(id: string, fileName: string): Promise<void> {
  const dir = assetsDir(id);
  const source = path.join(dir, fileName);
  if (!(await exists(source))) return;
  await fs.mkdir(path.join(dir, TRASH_DIR), { recursive: true });
  await fs.rename(source, path.join(dir, TRASH_DIR, `${Date.now()}-${fileName}`));
}
