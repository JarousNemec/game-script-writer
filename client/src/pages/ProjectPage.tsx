// Rám otevřeného projektu: horní lišta (ukládání, undo/redo), boční navigace, obsah sekce.
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { allLevels, type Project } from '../../../shared/src/index.ts';
import { api } from '../api.ts';
import { sectionPath, type SectionId } from '../lib/navigation.ts';
import { AssetsSection } from '../sections/AssetsSection.tsx';
import { IdeasSection } from '../sections/IdeasSection.tsx';
import { MapsSection } from '../sections/maps/MapsSection.tsx';
import { OverviewSection } from '../sections/OverviewSection.tsx';
import { StorySection } from '../sections/StorySection.tsx';
import { TimelineSection } from '../sections/TimelineSection.tsx';
import {
  CharactersSection,
  EnemyTypesSection,
  FactionsSection,
  ItemsSection,
  PlacesSection,
  RoutesSection,
} from '../sections/WorldSections.tsx';
import { saveNow, useProjectStore, type SaveState } from '../store/projectStore.ts';
import styles from './ProjectPage.module.scss';

interface NavEntry {
  id: SectionId;
  label: string;
  count?: (p: Project) => number;
}

const NAV_GROUPS: { title: string; entries: NavEntry[] }[] = [
  {
    title: 'Game',
    entries: [
      { id: 'overview', label: 'Overview' },
      { id: 'story', label: 'Story', count: (p) => allLevels(p).length },
      { id: 'notes', label: 'Notes & ideas', count: (p) => p.ideas.length },
    ],
  },
  {
    title: 'World',
    entries: [
      { id: 'characters', label: 'Characters', count: (p) => p.characters.length },
      { id: 'enemies', label: 'Enemy types', count: (p) => p.enemyTypes.length },
      { id: 'factions', label: 'Factions', count: (p) => p.factions.length },
      { id: 'places', label: 'Places', count: (p) => p.places.length },
      { id: 'routes', label: 'Routes', count: (p) => p.routes.length },
      { id: 'items', label: 'Items', count: (p) => p.items.length },
      { id: 'timeline', label: 'Timeline', count: (p) => p.timeline.length },
    ],
  },
  {
    title: 'Overview tools',
    entries: [
      { id: 'maps', label: 'Mind maps', count: (p) => p.maps.length },
      { id: 'assets', label: 'Files', count: (p) => p.assets.length },
    ],
  },
];

const SECTIONS: Record<SectionId, () => ReactNode> = {
  overview: () => <OverviewSection />,
  story: () => <StorySection />,
  characters: () => <CharactersSection />,
  enemies: () => <EnemyTypesSection />,
  places: () => <PlacesSection />,
  routes: () => <RoutesSection />,
  items: () => <ItemsSection />,
  factions: () => <FactionsSection />,
  timeline: () => <TimelineSection />,
  notes: () => <IdeasSection />,
  maps: () => <MapsSection />,
  assets: () => <AssetsSection />,
};

const SAVE_LABELS: Record<SaveState, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes…',
  saving: 'Saving…',
  error: 'Saving failed – retrying',
  conflict: 'Changed elsewhere',
};

function isTextTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export function ProjectPage() {
  const { projectId = '', section = 'overview' } = useParams();
  const project = useProjectStore((s) => s.project);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    api
      .getProject(projectId)
      .then((p) => !cancelled && useProjectStore.getState().open(p))
      .catch((e: Error) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
      // Při odchodu z projektu dopíšeme rozpracované změny.
      void saveNow().finally(() => {
        // Mezitím se mohl otevřít jiný projekt – ten nezavírat.
        if (useProjectStore.getState().project?.id === projectId) useProjectStore.getState().close();
      });
    };
  }, [projectId]);

  // Klávesové zkratky; v textových polích nechává undo prohlížeči.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        void saveNow();
        return;
      }
      if (isTextTarget(e.target)) return;
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        useProjectStore.getState().undo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        useProjectStore.getState().redo();
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useProjectStore.getState().saveState !== 'saved') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  if (loadError) {
    return (
      <div className={styles.message}>
        <h2>Cannot open the project</h2>
        <p className="muted">{loadError}</p>
        <Link className="btn" to="/">
          ← All projects
        </Link>
      </div>
    );
  }
  if (!project || project.id !== projectId) return <div className={styles.message}>Loading…</div>;

  const renderSection = SECTIONS[section as SectionId] ?? SECTIONS.overview;

  return (
    <div className={styles.shell}>
      <TopBar project={project} />
      <div className={styles.main}>
        <nav className={styles.sidebar}>
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className={styles.navGroup}>
              <span className={styles.navTitle}>{group.title}</span>
              {group.entries.map((entry) => {
                const count = entry.count?.(project);
                return (
                  <NavLink
                    key={entry.id}
                    to={sectionPath(project.id, entry.id)}
                    className={({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`}
                  >
                    <span>{entry.label}</span>
                    {count !== undefined && count > 0 && <span className={styles.navCount}>{count}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
        <main className={styles.content}>{renderSection()}</main>
      </div>
    </div>
  );
}

function TopBar({ project }: { project: Project }) {
  const saveState = useProjectStore((s) => s.saveState);
  const saveError = useProjectStore((s) => s.saveError);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);

  const reload = async () => {
    if (!window.confirm('Reload the project from disk? Changes made in this tab since the last save will be lost.')) return;
    const fresh = await api.getProject(project.id);
    useProjectStore.getState().open(fresh);
  };

  return (
    <header className={styles.topbar}>
      <Link to="/" className={styles.home} title="All projects">
        ←
      </Link>
      <span className={styles.projectTitle}>{project.meta.title || '(untitled)'}</span>
      <span className={`${styles.save} ${styles[saveState] ?? ''}`} title={saveError ?? undefined}>
        <span className={styles.saveDot} />
        {SAVE_LABELS[saveState]}
      </span>
      {saveState === 'conflict' && (
        <button className="btn small" onClick={() => void reload()}>
          Reload
        </button>
      )}
      <div className={styles.spacer} />
      <button className="btn ghost small" disabled={!canUndo} onClick={() => useProjectStore.getState().undo()} title="Undo (Ctrl+Z)">
        ↶ Undo
      </button>
      <button className="btn ghost small" disabled={!canRedo} onClick={() => useProjectStore.getState().redo()} title="Redo (Ctrl+Y)">
        ↷ Redo
      </button>
    </header>
  );
}
