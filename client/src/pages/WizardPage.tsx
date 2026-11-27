// Průvodce založením projektu: 1) základ hry, 2) postavy a místa (lze přeskočit), 3) náhled.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  CHARACTER_ROLES,
  GENRES,
  TONES,
  createEmptyProject,
  draftFromInput,
  emptyWizardInput,
  projectFromWizard,
  type CharacterRole,
  type WizardDraft,
  type WizardInput,
} from '../../../shared/src/index.ts';
import { api } from '../api.ts';
import { Field, TextArea, TextField } from '../components/Fields.tsx';
import { PlannedLevelsField } from '../components/PlannedLevelsField.tsx';
import { sectionPath } from '../lib/navigation.ts';
import styles from './WizardPage.module.scss';

const STEPS = ['Your game', 'People & places', 'Preview'];

export function WizardPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [input, setInput] = useState<WizardInput>(emptyWizardInput);
  const [draft, setDraft] = useState<WizardDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof WizardInput>(key: K, value: WizardInput[K]) => setInput((i) => ({ ...i, [key]: value }));
  const titleMissing = !input.title.trim();

  const create = async (empty: boolean) => {
    setBusy(true);
    setError(null);
    try {
      let project;
      if (empty) {
        project = createEmptyProject(input.title.trim());
        project.meta.genre = input.genre.trim();
        project.meta.logline = input.logline.trim();
        project.meta.tone = input.tone.trim();
      } else {
        project = projectFromWizard(input, draft ?? draftFromInput(input));
      }
      const created = await api.createProject(project);
      navigate(sectionPath(created.id, 'overview'));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const goPreview = () => {
    setDraft(draftFromInput(input));
    setStep(2);
  };

  return (
    <div className={styles.page}>
      <Link to="/" className="small">
        ← All projects
      </Link>
      <h1>New project</h1>
      <ol className={styles.steps}>
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? styles.current : i < step ? styles.done : ''}>
            <span>{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <div className={`card ${styles.body}`}>
        {step === 0 && (
          <div className="stack">
            <p className="muted">
              Only the title is required. Everything can be changed later – just write what you know now.
            </p>
            <TextField label="Title of the game" value={input.title} autoFocus onChange={(v) => set('title', v)} placeholder="e.g. Cactus McCoy 4" />
            <TextArea
              label="Main idea"
              hint="One or two sentences: who wants what, and what stands in the way."
              value={input.logline}
              rows={3}
              onChange={(v) => set('logline', v)}
              placeholder="e.g. A cursed cowboy must find the stolen Thorn Emerald before the curse turns him into a cactus forever."
            />
            <div className={styles.threeCols}>
              <Field label="Genre">
                <input className="input" list="wizard-genres" value={input.genre} onChange={(e) => set('genre', e.target.value)} />
              </Field>
              <Field label="Tone">
                <input className="input" list="wizard-tones" value={input.tone} onChange={(e) => set('tone', e.target.value)} />
              </Field>
              <PlannedLevelsField
                label="How many levels?"
                hint={input.endless ? 'Levels will be generated procedurally.' : 'Rough guess, 0–30'}
                value={input.endless ? null : input.levelCount}
                max={30}
                onChange={(v) => setInput((i) => (v === null ? { ...i, endless: true } : { ...i, endless: false, levelCount: v }))}
              />
            </div>
            <datalist id="wizard-genres">
              {GENRES.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            <datalist id="wizard-tones">
              {TONES.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        )}

        {step === 1 && (
          <div className="stack">
            <p className="muted">Optional. Fill in what you already have in mind, leave the rest empty.</p>
            <fieldset className={styles.group}>
              <legend>Hero</legend>
              <div className="grid-2">
                <TextField label="Name" value={input.heroName} onChange={(v) => set('heroName', v)} placeholder="e.g. McCoy" />
                <TextField label="What do they want?" value={input.heroGoal} onChange={(v) => set('heroGoal', v)} />
              </div>
              <TextField label="Who are they?" value={input.heroDescription} onChange={(v) => set('heroDescription', v)} />
            </fieldset>
            <fieldset className={styles.group}>
              <legend>Villain</legend>
              <div className="grid-2">
                <TextField label="Name" value={input.villainName} onChange={(v) => set('villainName', v)} placeholder="e.g. Hex Hatfield" />
                <TextField label="What do they want?" value={input.villainGoal} onChange={(v) => set('villainGoal', v)} />
              </div>
              <TextField label="Who are they?" value={input.villainDescription} onChange={(v) => set('villainDescription', v)} />
            </fieldset>
            <TextArea
              label="Other characters"
              hint={'One per line. Optionally add a short description after a dash: “Jack - an old friend, now a bandit”.'}
              value={input.otherCharacters}
              rows={4}
              onChange={(v) => set('otherCharacters', v)}
            />
            <fieldset className={styles.group}>
              <legend>Main place</legend>
              <div className="grid-2">
                <TextField label="Name" value={input.mainPlaceName} onChange={(v) => set('mainPlaceName', v)} placeholder="e.g. Dusty Gulch" />
                <TextField label="Description" value={input.mainPlaceDescription} onChange={(v) => set('mainPlaceDescription', v)} />
              </div>
            </fieldset>
            <TextArea
              label="Other places"
              hint="One per line, same format as characters."
              value={input.otherPlaces}
              rows={3}
              onChange={(v) => set('otherPlaces', v)}
            />
          </div>
        )}

        {step === 2 && draft && <Preview input={input} draft={draft} onChange={setDraft} />}

        {error && <p className={styles.error}>{error}</p>}
      </div>

      <div className={styles.actions}>
        {step === 0 && (
          <>
            <button className="btn ghost" disabled={titleMissing || busy} onClick={() => void create(true)}>
              Create empty project
            </button>
            <button className="btn primary" disabled={titleMissing} onClick={() => setStep(1)}>
              Next: people & places →
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <button className="btn" onClick={() => setStep(0)}>
              ← Back
            </button>
            <button className="btn primary" onClick={goPreview}>
              Next: preview →
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <button className="btn" onClick={() => setStep(1)}>
              ← Back
            </button>
            <button className="btn primary" disabled={busy} onClick={() => void create(false)}>
              {busy ? 'Creating…' : 'Create project'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Preview({ input, draft, onChange }: { input: WizardInput; draft: WizardDraft; onChange: (d: WizardDraft) => void }) {
  const characters = draft.characters;
  const places = draft.places;
  const included = characters.filter((c) => c.include);
  const hero = included.find((c) => c.role === 'hero');
  const villain = included.find((c) => c.role === 'villain');
  const mainPlace = places.find((p) => p.include && p.isMain);

  const patchCharacter = (key: string, patch: Partial<WizardDraft['characters'][number]>) =>
    onChange({ ...draft, characters: characters.map((c) => (c.key === key ? { ...c, ...patch } : c)) });
  const patchPlace = (key: string, patch: Partial<WizardDraft['places'][number]>) =>
    onChange({ ...draft, places: places.map((p) => (p.key === key ? { ...p, ...patch } : p)) });

  return (
    <div className="stack">
      <p className="muted">This will be created for “{input.title.trim()}”. Uncheck what you don't want, fix names if needed.</p>

      <div>
        <h3 className={styles.previewTitle}>Characters ({included.length})</h3>
        {characters.length === 0 && <p className="muted small">No characters – you can add them later.</p>}
        {characters.map((c) => (
          <div key={c.key} className={styles.previewRow}>
            <input type="checkbox" checked={c.include} onChange={(e) => patchCharacter(c.key, { include: e.target.checked })} />
            <input className="input" value={c.name} onChange={(e) => patchCharacter(c.key, { name: e.target.value })} />
            <select className="select" value={c.role} onChange={(e) => patchCharacter(c.key, { role: e.target.value as CharacterRole })}>
              {CHARACTER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <span className="muted small">{c.description}</span>
          </div>
        ))}
      </div>

      <div>
        <h3 className={styles.previewTitle}>Places ({places.filter((p) => p.include).length})</h3>
        {places.length === 0 && <p className="muted small">No places – you can add them later.</p>}
        {places.map((p) => (
          <div key={p.key} className={styles.previewRow}>
            <input type="checkbox" checked={p.include} onChange={(e) => patchPlace(p.key, { include: e.target.checked })} />
            <input className="input" value={p.name} onChange={(e) => patchPlace(p.key, { name: e.target.value })} />
            <span className="badge">{p.isMain ? 'main place' : 'place'}</span>
            <span className="muted small">{p.description}</span>
          </div>
        ))}
      </div>

      <div>
        <h3 className={styles.previewTitle}>Story structure</h3>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <PlannedLevelsField
            label="Levels"
            value={draft.endless ? null : draft.levelCount}
            max={30}
            onChange={(v) => onChange(v === null ? { ...draft, endless: true } : { ...draft, endless: false, levelCount: v })}
          />
          <span className="muted small" style={{ paddingBottom: 8 }}>
            {draft.endless
              ? `Endless game: one area “${mainPlace?.name || 'Area 1'}” with a “Generated level” and an outline for its generation rules.`
              : draft.levelCount > 0
                ? `One area “${mainPlace?.name || 'Area 1'}” with ${draft.levelCount} empty levels.`
                : 'No levels yet.'}
          </span>
        </div>
      </div>

      <div>
        <h3 className={styles.previewTitle}>Mind map & relations</h3>
        <ul className={styles.previewList}>
          {hero && villain && (
            <li>
              Relation: <strong>{hero.name}</strong> <em>nemesis</em> <strong>{villain.name}</strong>
            </li>
          )}
          {hero && mainPlace && (
            <li>
              Relation: <strong>{hero.name}</strong> <em>starts in</em> <strong>{mainPlace.name}</strong>
            </li>
          )}
          {(hero || villain || mainPlace) && <li>A map “Overview” with the hero, the villain and the main place.</li>}
          {!hero && !villain && !mainPlace && <li className="muted">Nothing – add a hero, a villain or a main place to get a starter map.</li>}
        </ul>
      </div>
    </div>
  );
}
