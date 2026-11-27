// Přehled projektu: základní údaje o hře, počty objektů a nenápadné tipy, co doplnit dál.
import { Link } from 'react-router';
import { GENRES, TONES, allLevels, allScenes, type Project, type ProjectMeta } from '../../../shared/src/index.ts';
import { Field, TextArea } from '../components/Fields.tsx';
import { PlannedLevelsField } from '../components/PlannedLevelsField.tsx';
import { sectionPath, type SectionId } from '../lib/navigation.ts';
import { useProject, useProjectStore } from '../store/projectStore.ts';
import styles from './OverviewSection.module.scss';

function setMeta<K extends keyof ProjectMeta>(field: K, value: ProjectMeta[K]) {
  useProjectStore.getState().update((d) => void (d.meta[field] = value), `meta.${field}`);
}

interface Hint {
  text: string;
  section: SectionId;
}

// Jednoduchá pravidla, ne AI: co v projektu zatím chybí.
function nextSteps(project: Project): Hint[] {
  const hints: Hint[] = [];
  const levels = allLevels(project);
  const scenes = allScenes(project);
  if (!project.meta.logline.trim()) hints.push({ text: 'Write the main idea of the game in one sentence (above).', section: 'overview' });
  if (!project.characters.some((c) => c.role === 'hero')) hints.push({ text: 'Who is the hero? Add a character with the role “Hero”.', section: 'characters' });
  if (!project.characters.some((c) => c.role === 'villain')) hints.push({ text: 'Every story needs opposition – add a villain.', section: 'characters' });
  if (project.places.length === 0) hints.push({ text: 'Where does the story happen? Add a few places.', section: 'places' });
  if (project.areas.length === 0) hints.push({ text: 'Plan the game: add an area and its levels in Story.', section: 'story' });
  if (levels.length > 0 && levels.every((l) => !l.introText.trim())) hints.push({ text: 'Write an intro text for your first level.', section: 'story' });
  if (levels.length > 0 && scenes.length === 0) hints.push({ text: 'Add a scene with dialogue to one of the levels.', section: 'story' });
  if (levels.length > 0 && !levels.some((l) => l.bossRef)) hints.push({ text: 'Pick a boss for at least one level.', section: 'story' });
  if (project.characters.length >= 2 && project.relations.length === 0) hints.push({ text: 'Connect your characters on a mind map to describe their relations.', section: 'maps' });
  return hints.slice(0, 4);
}

export function OverviewSection() {
  const project = useProject();
  const { meta } = project;
  const levels = allLevels(project);
  const scenes = allScenes(project);
  const dialogueLines = scenes.reduce((n, s) => n + s.dialogue.length, 0);
  const hints = nextSteps(project);

  const stats: { label: string; value: number; section: SectionId }[] = [
    { label: 'Characters', value: project.characters.length, section: 'characters' },
    { label: 'Enemy types', value: project.enemyTypes.length, section: 'enemies' },
    { label: 'Places', value: project.places.length, section: 'places' },
    { label: 'Areas', value: project.areas.length, section: 'story' },
    { label: 'Levels', value: levels.length, section: 'story' },
    { label: 'Scenes', value: scenes.length, section: 'story' },
    { label: 'Dialogue lines', value: dialogueLines, section: 'story' },
    { label: 'Notes', value: project.ideas.length, section: 'notes' },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.main}>
        <input
          className={styles.title}
          value={meta.title}
          placeholder="Game title"
          onChange={(e) => setMeta('title', e.target.value)}
        />
        <TextArea
          label="Main idea"
          hint="One or two sentences: who wants what, and what stands in the way."
          value={meta.logline}
          rows={2}
          placeholder="e.g. A cursed cowboy chases the bandit who stole his ranch, before the curse turns him into a cactus forever."
          onChange={(v) => setMeta('logline', v)}
        />
        <div className={styles.metaRow}>
          <Field label="Genre">
            <input className="input" list="genre-options" value={meta.genre} onChange={(e) => setMeta('genre', e.target.value)} />
          </Field>
          <Field label="Tone">
            <input className="input" list="tone-options" value={meta.tone} onChange={(e) => setMeta('tone', e.target.value)} />
          </Field>
          <PlannedLevelsField
            value={meta.targetLevelCount}
            hint={
              meta.targetLevelCount === null
                ? 'Generated levels – describe the rules in Gameplay notes.'
                : `${levels.length} written so far`
            }
            onChange={(v) => setMeta('targetLevelCount', v)}
          />
        </div>
        <datalist id="genre-options">
          {GENRES.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <datalist id="tone-options">
          {TONES.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <TextArea
          label="Synopsis"
          hint="The whole story from beginning to end in a few paragraphs. It is fine to change it often."
          value={meta.synopsis}
          rows={10}
          placeholder="Beginning – what is the normal world and what breaks it? Middle – how does it get worse? End – how is it resolved?"
          onChange={(v) => setMeta('synopsis', v)}
        />
      </div>
      <aside className={styles.side}>
        <div className={styles.panel}>
          <h3>In this project</h3>
          <div className={styles.stats}>
            {stats.map((s) => (
              <Link key={s.label} to={sectionPath(project.id, s.section)} className={styles.stat}>
                <span className={styles.statValue}>{s.value}</span>
                <span className={styles.statLabel}>{s.label}</span>
              </Link>
            ))}
          </div>
        </div>
        {hints.length > 0 && (
          <div className={styles.panel}>
            <h3>What next?</h3>
            <ul className={styles.hints}>
              {hints.map((h) => (
                <li key={h.text}>
                  {h.section === 'overview' ? h.text : <Link to={sectionPath(project.id, h.section)}>{h.text}</Link>}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="muted small">Saved in your projects folder as {project.id}/project.json</p>
      </aside>
    </div>
  );
}
