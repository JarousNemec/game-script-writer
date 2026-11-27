// Úvodní obrazovka: seznam projektů ve složce projektů a založení nového.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { ProjectSummary } from '../../../shared/src/index.ts';
import { api } from '../api.ts';
import { sectionPath } from '../lib/navigation.ts';
import styles from './StartPage.module.scss';

export function StartPage() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listProjects()
      .then(setProjects)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Game Script Writer</h1>
          <p className="muted">Plan the story of your game – characters, places, levels, scenes and how it all connects.</p>
        </div>
        <Link to="/new" className="btn primary">
          + New project
        </Link>
      </header>

      {error && <p className={styles.error}>{error}</p>}
      {!projects && !error && <p className="muted">Loading…</p>}
      {projects && projects.length === 0 && (
        <div className={`card ${styles.welcome}`}>
          <h2>Welcome!</h2>
          <p>
            Start a new project. A short form will ask you a few questions about your game – the main idea, the hero, the villain
            and where it happens – and prepare the first characters, places and levels for you.
          </p>
          <div>
            <Link to="/new" className="btn primary">
              Start a new project
            </Link>
          </div>
        </div>
      )}
      {projects && projects.length > 0 && (
        <div className={styles.grid}>
          {projects.map((p) => (
            <Link key={p.id} to={sectionPath(p.id, 'overview')} className={`card ${styles.project}`}>
              <h2>{p.title || '(untitled)'}</h2>
              {(p.genre || p.endless) && (
                <div className="row">
                  {p.genre && <span className="badge">{p.genre}</span>}
                  {p.endless && (
                    <span className="badge" style={{ color: 'var(--accent)', background: 'var(--accent-soft)' }}>
                      ∞ Endless
                    </span>
                  )}
                </div>
              )}
              {p.logline && <p className={styles.logline}>{p.logline}</p>}
              <span className="muted small">Edited {new Date(p.updatedAt).toLocaleString()}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
