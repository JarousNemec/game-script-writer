// Detail scény: kde a kdo, a dialog ve stylu scénáře (s náhledem pro čtení).
import { useState } from 'react';
import { Link } from 'react-router';
import {
  createDialogueLine,
  locateScene,
  type Area,
  type DialogueLine,
  type Level,
  type Scene,
} from '../../../../shared/src/index.ts';
import { EntityEditor } from '../../components/EntityEditor.tsx';
import { EntityMultiSelect, EntitySelect } from '../../components/EntitySelect.tsx';
import { SortableList, moveItem } from '../../components/SortableList.tsx';
import { sectionPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import styles from './story.module.scss';

function editScene(sceneId: string, recipe: (scene: Scene) => void, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const scene = locateScene(draft, sceneId)?.scene;
    if (scene) recipe(scene);
  }, mergeKey);
}

interface Props {
  area: Area;
  level: Level;
  scene: Scene;
}

export function SceneDetail({ area, level, scene }: Props) {
  const project = useProject();
  const ref = { kind: 'scene' as const, id: scene.id };
  return (
    <EntityEditor
      key={scene.id}
      entityRef={ref}
      entity={scene}
      afterDeletePath={sectionPath(project.id, 'story', level.id)}
      descriptionPlaceholder="What happens in this scene? Why is it important for the story?"
      breadcrumb={
        <>
          <Link to={sectionPath(project.id, 'story', area.id)}>{area.name || '(unnamed area)'}</Link> ›{' '}
          <Link to={sectionPath(project.id, 'story', level.id)}>{level.name || '(unnamed level)'}</Link>
        </>
      }
      header={
        <div className="grid-2">
          <EntitySelect
            label="Where"
            kind="place"
            value={scene.placeId}
            onChange={(id) => editScene(scene.id, (s) => void (s.placeId = id))}
          />
          <EntityMultiSelect
            label="Who is present"
            kind="character"
            value={scene.characterIds}
            onChange={(ids) => editScene(scene.id, (s) => void (s.characterIds = ids))}
          />
        </div>
      }
    >
      <DialogueEditor scene={scene} />
    </EntityEditor>
  );
}

function DialogueEditor({ scene }: { scene: Scene }) {
  const project = useProject();
  const [mode, setMode] = useState<'edit' | 'read'>('edit');
  // Přítomné postavy nahoře, ostatní pod nimi.
  const present = project.characters.filter((c) => scene.characterIds.includes(c.id));
  const others = project.characters.filter((c) => !scene.characterIds.includes(c.id));

  const editLine = (lineId: string, patch: Partial<DialogueLine>, mergeKey?: string) =>
    editScene(
      scene.id,
      (s) => {
        const line = s.dialogue.find((l) => l.id === lineId);
        if (line) Object.assign(line, patch);
      },
      mergeKey,
    );

  // Nová replika za danou pozici; mluvčí se střídá jako v rozhovoru dvou postav.
  const addLine = (afterIndex: number) => {
    const last = scene.dialogue[afterIndex];
    const beforeLast = scene.dialogue[afterIndex - 1];
    let speakerId: string | null;
    if (!last) speakerId = present[0]?.id ?? null;
    else if (beforeLast && beforeLast.speakerId !== last.speakerId) speakerId = beforeLast.speakerId;
    else speakerId = present.find((c) => c.id !== last.speakerId)?.id ?? last.speakerId;
    const line = createDialogueLine(speakerId);
    editScene(scene.id, (s) => void s.dialogue.splice(afterIndex + 1, 0, line));
    // Kurzor rovnou do nového řádku.
    requestAnimationFrame(() => document.getElementById(`line-${line.id}`)?.focus());
  };

  return (
    <div className="field">
      <div className="section-title">
        <span className="label">Dialogue</span>
        <div className="row">
          <button className={`btn small ${mode === 'edit' ? '' : 'ghost'}`} onClick={() => setMode('edit')}>
            Edit
          </button>
          <button className={`btn small ${mode === 'read' ? '' : 'ghost'}`} onClick={() => setMode('read')}>
            Read as script
          </button>
        </div>
      </div>
      {mode === 'read' ? (
        <ScriptView scene={scene} />
      ) : (
        <>
          {scene.dialogue.length === 0 && (
            <p className={styles.tip}>
              Write the conversation line by line: pick who speaks, optionally how (“angrily”, “whispers”), and what they say.
              Tip: Ctrl+Enter in a line adds the next one.
            </p>
          )}
          <SortableList
            className={styles.dialogue}
            items={scene.dialogue}
            onMove={(from, to) => editScene(scene.id, (s) => void (s.dialogue = moveItem(s.dialogue, from, to)))}
            renderItem={(line, index) => (
              <div className={styles.line}>
                <div className={styles.lineMeta}>
                  <select
                    className="select"
                    value={line.speakerId ?? ''}
                    onChange={(e) => editLine(line.id, { speakerId: e.target.value || null })}
                  >
                    <option value="">Narrator / action</option>
                    {present.length > 0 && (
                      <optgroup label="In this scene">
                        {present.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || '(unnamed)'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {others.length > 0 && (
                      <optgroup label="Other characters">
                        {others.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name || '(unnamed)'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <input
                    className={`input ${styles.direction}`}
                    placeholder="(how / action)"
                    value={line.direction}
                    onChange={(e) => editLine(line.id, { direction: e.target.value }, `${line.id}.direction`)}
                  />
                </div>
                <textarea
                  id={`line-${line.id}`}
                  className={`textarea ${styles.lineText}`}
                  rows={2}
                  placeholder={line.speakerId ? 'What do they say?' : 'What happens?'}
                  value={line.text}
                  onChange={(e) => editLine(line.id, { text: e.target.value }, `${line.id}.text`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      addLine(index);
                    }
                  }}
                />
                <button
                  className="btn ghost icon"
                  title="Remove line"
                  onClick={() => editScene(scene.id, (s) => void (s.dialogue = s.dialogue.filter((l) => l.id !== line.id)))}
                >
                  ×
                </button>
              </div>
            )}
          />
          <div>
            <button className="btn" onClick={() => addLine(scene.dialogue.length - 1)}>
              + Add line
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// Čtecí náhled ve formátu filmového scénáře.
function ScriptView({ scene }: { scene: Scene }) {
  const project = useProject();
  const place = project.places.find((p) => p.id === scene.placeId);
  const name = (id: string | null) => project.characters.find((c) => c.id === id)?.name ?? '';
  return (
    <div className={styles.script}>
      <div className={styles.scriptHeading}>
        {scene.name || 'Scene'}
        {place ? ` — ${place.name}` : ''}
      </div>
      {scene.description && <div className={styles.scriptAction}>{scene.description}</div>}
      {scene.dialogue.length === 0 && <p className="muted">No dialogue yet.</p>}
      {scene.dialogue.map((line) =>
        line.speakerId ? (
          <div key={line.id} className={styles.scriptLine}>
            <div className={styles.scriptSpeaker}>{name(line.speakerId) || '(deleted character)'}</div>
            {line.direction && <div className={styles.scriptDirection}>({line.direction})</div>}
            <div className={styles.scriptText}>{line.text}</div>
          </div>
        ) : (
          <div key={line.id} className={styles.scriptAction}>
            {line.direction && <em>({line.direction}) </em>}
            {line.text}
          </div>
        ),
      )}
    </div>
  );
}
