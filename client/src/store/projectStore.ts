// Stav otevřeného projektu: data, historie pro undo/redo a automatické ukládání.
import { create } from 'zustand';
import {
  locateLevel,
  locateScene,
  type BaseEntity,
  type EntityRef,
  type Idea,
  type Project,
} from '../../../shared/src/index.ts';
import { ApiError, api } from '../api.ts';

const HISTORY_LIMIT = 100;
// Psaní do stejného pole během této doby se v historii slučuje do jednoho kroku.
const MERGE_WINDOW_MS = 1500;
const AUTOSAVE_DELAY_MS = 1000;

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

interface ProjectState {
  project: Project | null;
  past: Project[];
  future: Project[];
  mergeKey: string | null;
  mergeAt: number;
  // Počítadlo změn – autosave podle něj pozná, že se během ukládání něco změnilo.
  changeCounter: number;
  saveState: SaveState;
  saveError: string | null;

  open: (project: Project) => void;
  close: () => void;
  update: (recipe: (draft: Project) => void, mergeKey?: string) => void;
  replace: (next: Project) => void;
  undo: () => void;
  redo: () => void;
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  project: null,
  past: [],
  future: [],
  mergeKey: null,
  mergeAt: 0,
  changeCounter: 0,
  saveState: 'saved',
  saveError: null,

  open: (project) =>
    set({ project, past: [], future: [], mergeKey: null, mergeAt: 0, changeCounter: 0, saveState: 'saved', saveError: null }),

  close: () => set({ project: null, past: [], future: [], mergeKey: null }),

  update: (recipe, mergeKey) => {
    const { project } = get();
    if (!project) return;
    const draft = structuredClone(project);
    recipe(draft);
    commit(draft, mergeKey);
  },

  replace: (next) => commit(next),

  undo: () => {
    const { project, past, future } = get();
    if (!project || past.length === 0) return;
    const previous = past[past.length - 1]!;
    set({
      project: previous,
      past: past.slice(0, -1),
      future: [project, ...future],
      mergeKey: null,
      changeCounter: get().changeCounter + 1,
    });
    scheduleSave();
  },

  redo: () => {
    const { project, past, future } = get();
    if (!project || future.length === 0) return;
    const [nextProject, ...rest] = future;
    set({
      project: nextProject!,
      past: [...past, project].slice(-HISTORY_LIMIT),
      future: rest,
      mergeKey: null,
      changeCounter: get().changeCounter + 1,
    });
    scheduleSave();
  },
}));

function commit(next: Project, mergeKey?: string) {
  const state = useProjectStore.getState();
  if (!state.project) return;
  const now = Date.now();
  const merge = mergeKey !== undefined && mergeKey === state.mergeKey && now - state.mergeAt < MERGE_WINDOW_MS;
  useProjectStore.setState({
    project: next,
    past: merge ? state.past : [...state.past, state.project].slice(-HISTORY_LIMIT),
    future: [],
    mergeKey: mergeKey ?? null,
    mergeAt: now,
    changeCounter: state.changeCounter + 1,
  });
  scheduleSave();
}

// --- autosave ---

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let saving = false;

function scheduleSave() {
  const { saveState } = useProjectStore.getState();
  if (saveState === 'conflict') return;
  if (saveState !== 'saving') useProjectStore.setState({ saveState: 'dirty' });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
}

export async function saveNow(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const state = useProjectStore.getState();
  if (!state.project || saving || state.saveState === 'conflict') return;
  saving = true;
  const counterAtStart = state.changeCounter;
  useProjectStore.setState({ saveState: 'saving' });
  try {
    const result = await api.saveProject(state.project);
    // Novou revizi zapíšeme do aktuálních dat i do historie, ať další uložení (i po undo) projde.
    const current = useProjectStore.getState();
    const withRevision = (p: Project): Project => ({
      ...p,
      revision: result.revision,
      meta: { ...p.meta, updatedAt: result.updatedAt },
    });
    useProjectStore.setState({
      project: current.project ? withRevision(current.project) : null,
      past: current.past.map(withRevision),
      future: current.future.map(withRevision),
      saveState: current.changeCounter === counterAtStart ? 'saved' : 'dirty',
      saveError: null,
    });
    if (current.changeCounter !== counterAtStart) scheduleSave();
  } catch (error) {
    const conflict = error instanceof ApiError && error.status === 409;
    useProjectStore.setState({
      saveState: conflict ? 'conflict' : 'error',
      saveError: (error as Error).message,
    });
    // Dočasnou chybu (např. spadlý server) zkusíme znovu.
    if (!conflict) saveTimer = setTimeout(() => void saveNow(), 5000);
  } finally {
    saving = false;
  }
}

// --- pomocníci pro úpravy ---

// Vrátí měnitelný objekt v draftu podle odkazu (pro použití uvnitř update()).
export function getMutable(draft: Project, ref: EntityRef): BaseEntity | Idea | undefined {
  switch (ref.kind) {
    case 'character':
      return draft.characters.find((e) => e.id === ref.id);
    case 'enemyType':
      return draft.enemyTypes.find((e) => e.id === ref.id);
    case 'place':
      return draft.places.find((e) => e.id === ref.id);
    case 'route':
      return draft.routes.find((e) => e.id === ref.id);
    case 'item':
      return draft.items.find((e) => e.id === ref.id);
    case 'faction':
      return draft.factions.find((e) => e.id === ref.id);
    case 'area':
      return draft.areas.find((e) => e.id === ref.id);
    case 'level':
      return locateLevel(draft, ref.id)?.level;
    case 'scene':
      return locateScene(draft, ref.id)?.scene;
    case 'event':
      return draft.timeline.find((e) => e.id === ref.id);
    case 'idea':
      return draft.ideas.find((e) => e.id === ref.id);
  }
}

// Změní jedno nebo víc polí objektu; mergeKey slučuje psaní do jednoho kroku historie.
export function patchEntity<T extends object>(ref: EntityRef, patch: Partial<T>, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const target = getMutable(draft, ref);
    if (target) Object.assign(target, patch);
  }, mergeKey);
}

export function useProject(): Project {
  const project = useProjectStore((s) => s.project);
  if (!project) throw new Error('useProject() used outside of an open project.');
  return project;
}
