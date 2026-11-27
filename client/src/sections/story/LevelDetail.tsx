// Detail levelu: příběh levelu (intro/outro), scény, nepřátelé a boss, výzvy, poklady,
// cutscény a poznámky k hratelnosti – po vzoru Cactus McCoy.
import { useState } from 'react';
import { Link } from 'react-router';
import {
  createChallenge,
  createCutscene,
  createTreasure,
  locateLevel,
  type Area,
  type Cutscene,
  type Level,
} from '../../../../shared/src/index.ts';
import { MediaListPicker } from '../../components/AssetPicker.tsx';
import { EntityEditor } from '../../components/EntityEditor.tsx';
import { EntityMultiSelect } from '../../components/EntitySelect.tsx';
import { Field, SelectField, TextArea, TextField } from '../../components/Fields.tsx';
import { SortableList, moveItem } from '../../components/SortableList.tsx';
import { Tabs } from '../../components/Tabs.tsx';
import { sectionPath } from '../../lib/navigation.ts';
import { useProject, useProjectStore } from '../../store/projectStore.ts';
import styles from './story.module.scss';

function editLevel(levelId: string, recipe: (level: Level) => void, mergeKey?: string) {
  useProjectStore.getState().update((draft) => {
    const level = locateLevel(draft, levelId)?.level;
    if (level) recipe(level);
  }, mergeKey);
}

interface Props {
  area: Area;
  level: Level;
  onAddScene: () => void;
}

export function LevelDetail({ area, level, onAddScene }: Props) {
  const project = useProject();
  const [tab, setTab] = useState('story');
  const levelIndex = area.levels.findIndex((l) => l.id === level.id);
  const areaIndex = project.areas.findIndex((a) => a.id === area.id);

  const moveToArea = (targetAreaId: string) => {
    useProjectStore.getState().update((draft) => {
      const from = draft.areas.find((a) => a.id === area.id);
      const to = draft.areas.find((a) => a.id === targetAreaId);
      const moving = from?.levels.find((l) => l.id === level.id);
      if (!from || !to || !moving || from === to) return;
      from.levels = from.levels.filter((l) => l.id !== level.id);
      to.levels.push(moving);
    });
  };

  return (
    <EntityEditor
      key={level.id}
      entityRef={{ kind: 'level', id: level.id }}
      entity={level}
      afterDeletePath={sectionPath(project.id, 'story', area.id)}
      descriptionPlaceholder="What is this level about in one or two sentences?"
      deleteWarning={level.scenes.length > 0 ? `Its ${level.scenes.length} scenes will be deleted too.` : undefined}
      breadcrumb={
        <>
          <Link to={sectionPath(project.id, 'story', area.id)}>{area.name || '(unnamed area)'}</Link> › Level {areaIndex + 1}-
          {levelIndex + 1}
        </>
      }
      side={
        <SelectField
          label="Area"
          value={area.id}
          options={project.areas.map((a) => ({ value: a.id, label: a.name || '(unnamed area)' }))}
          onChange={moveToArea}
        />
      }
    >
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'story', label: 'Intro & outro' },
          { id: 'scenes', label: 'Scenes', count: level.scenes.length },
          { id: 'enemies', label: 'Enemies & boss', count: level.enemyTypeIds.length + (level.bossRef ? 1 : 0) },
          { id: 'challenges', label: 'Challenges', count: level.challenges.length },
          { id: 'treasures', label: 'Treasures', count: level.treasures.length },
          { id: 'cutscenes', label: 'Cutscenes', count: level.cutscenes.length },
          { id: 'gameplay', label: 'Gameplay' },
        ]}
      >
        {tab === 'story' && <IntroOutroTab level={level} />}
        {tab === 'scenes' && <ScenesTab level={level} onAddScene={onAddScene} />}
        {tab === 'enemies' && <EnemiesTab level={level} />}
        {tab === 'challenges' && <ChallengesTab level={level} />}
        {tab === 'treasures' && <TreasuresTab level={level} />}
        {tab === 'cutscenes' && <CutscenesTab level={level} />}
        {tab === 'gameplay' && (
          <TextArea
            label="Gameplay notes"
            value={level.gameplayNotes}
            rows={10}
            placeholder="Level design ideas: layout, mechanics, new weapons, hazards, secrets, checkpoints, pacing…"
            onChange={(v) => editLevel(level.id, (l) => void (l.gameplayNotes = v), `${level.id}.gameplayNotes`)}
          />
        )}
      </Tabs>
    </EntityEditor>
  );
}

function IntroOutroTab({ level }: { level: Level }) {
  return (
    <>
      <p className={styles.tip}>
        The intro is shown before the level starts (what the player learns, why they go there). The outro is shown after
        finishing it (what changed, where to go next).
      </p>
      <TextArea
        label="Intro text"
        value={level.introText}
        rows={5}
        placeholder="e.g. McCoy follows the bandits' tracks into the abandoned mine…"
        onChange={(v) => editLevel(level.id, (l) => void (l.introText = v), `${level.id}.introText`)}
      />
      <TextArea
        label="Outro text"
        value={level.outroText}
        rows={5}
        placeholder="e.g. The mine collapses behind him. On the boss he finds a map of the railroad…"
        onChange={(v) => editLevel(level.id, (l) => void (l.outroText = v), `${level.id}.outroText`)}
      />
    </>
  );
}

function ScenesTab({ level, onAddScene }: { level: Level; onAddScene: () => void }) {
  const project = useProject();
  return (
    <>
      <p className={styles.tip}>
        Scenes are the story moments inside the level – a conversation, a discovery, an ambush. Drag them into order.
      </p>
      <SortableList
        className={styles.cards}
        items={level.scenes}
        onMove={(from, to) => editLevel(level.id, (l) => void (l.scenes = moveItem(l.scenes, from, to)))}
        renderItem={(scene, index) => (
          <Link to={sectionPath(project.id, 'story', scene.id)} className={styles.card} style={{ color: 'inherit', textDecoration: 'none' }}>
            <strong>
              {index + 1}. {scene.name || '(unnamed scene)'}
            </strong>
            {scene.description && <span className="muted">{scene.description}</span>}
            <span className="muted small">{scene.dialogue.length} dialogue lines</span>
          </Link>
        )}
      />
      <div>
        <button className="btn" onClick={onAddScene}>
          + Add scene
        </button>
      </div>
    </>
  );
}

function EnemiesTab({ level }: { level: Level }) {
  const project = useProject();
  const bossValue = level.bossRef ? `${level.bossRef.kind}:${level.bossRef.id}` : '';
  return (
    <>
      <Field label="Boss" hint="A named character (e.g. a villain) or an enemy type.">
        <select
          className="select"
          value={bossValue}
          onChange={(e) => {
            const [kind, id] = e.target.value.split(':');
            editLevel(level.id, (l) => {
              l.bossRef = kind && id ? { kind: kind as 'character' | 'enemyType', id } : null;
            });
          }}
        >
          <option value="">— no boss —</option>
          {project.characters.length > 0 && (
            <optgroup label="Characters">
              {project.characters.map((c) => (
                <option key={c.id} value={`character:${c.id}`}>
                  {c.name || '(unnamed)'}
                </option>
              ))}
            </optgroup>
          )}
          {project.enemyTypes.length > 0 && (
            <optgroup label="Enemy types">
              {project.enemyTypes.map((e) => (
                <option key={e.id} value={`enemyType:${e.id}`}>
                  {e.name || '(unnamed)'}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>
      <EntityMultiSelect
        label="Enemy types in this level"
        kind="enemyType"
        value={level.enemyTypeIds}
        onChange={(ids) => editLevel(level.id, (l) => void (l.enemyTypeIds = ids))}
      />
      {project.enemyTypes.length === 0 && (
        <p className="muted small">
          Create enemy types first in <Link to={sectionPath(project.id, 'enemies')}>Enemy types</Link>.
        </p>
      )}
    </>
  );
}

function ChallengesTab({ level }: { level: Level }) {
  return (
    <>
      <p className={styles.tip}>
        Optional goals inside the level, e.g. “Finish without losing health” or “Defeat 10 enemies with a shovel”.
      </p>
      <SortableList
        className={styles.cards}
        items={level.challenges}
        onMove={(from, to) => editLevel(level.id, (l) => void (l.challenges = moveItem(l.challenges, from, to)))}
        renderItem={(c) => {
          const edit = (field: 'title' | 'description' | 'reward', value: string) =>
            editLevel(
              level.id,
              (l) => {
                const target = l.challenges.find((x) => x.id === c.id);
                if (target) target[field] = value;
              },
              `${c.id}.${field}`,
            );
          return (
            <div className={styles.card}>
              <div className={styles.cardHead}>
                <input className={styles.titleInput} value={c.title} onChange={(e) => edit('title', e.target.value)} />
                <button
                  className="btn ghost icon"
                  title="Remove challenge"
                  onClick={() => editLevel(level.id, (l) => void (l.challenges = l.challenges.filter((x) => x.id !== c.id)))}
                >
                  ×
                </button>
              </div>
              <div className="grid-2">
                <TextArea label="Description" rows={2} value={c.description} onChange={(v) => edit('description', v)} />
                <TextField label="Reward" value={c.reward} placeholder="e.g. 500 coins" onChange={(v) => edit('reward', v)} />
              </div>
            </div>
          );
        }}
      />
      <div>
        <button className="btn" onClick={() => editLevel(level.id, (l) => void l.challenges.push(createChallenge()))}>
          + Add challenge
        </button>
      </div>
    </>
  );
}

function TreasuresTab({ level }: { level: Level }) {
  return (
    <>
      <p className={styles.tip}>Hidden treasures and secrets the player can find. Note where they are and how to get them.</p>
      <SortableList
        className={styles.cards}
        items={level.treasures}
        onMove={(from, to) => editLevel(level.id, (l) => void (l.treasures = moveItem(l.treasures, from, to)))}
        renderItem={(t) => {
          const edit = (field: 'name' | 'description' | 'hint', value: string) =>
            editLevel(
              level.id,
              (l) => {
                const target = l.treasures.find((x) => x.id === t.id);
                if (target) target[field] = value;
              },
              `${t.id}.${field}`,
            );
          return (
            <div className={styles.card}>
              <div className={styles.cardHead}>
                <input className={styles.titleInput} value={t.name} onChange={(e) => edit('name', e.target.value)} />
                <button
                  className="btn ghost icon"
                  title="Remove treasure"
                  onClick={() => editLevel(level.id, (l) => void (l.treasures = l.treasures.filter((x) => x.id !== t.id)))}
                >
                  ×
                </button>
              </div>
              <div className="grid-2">
                <TextArea label="What is it" rows={2} value={t.description} onChange={(v) => edit('description', v)} />
                <TextArea
                  label="Where / how to find it"
                  rows={2}
                  value={t.hint}
                  placeholder="e.g. behind the waterfall, needs dynamite"
                  onChange={(v) => edit('hint', v)}
                />
              </div>
            </div>
          );
        }}
      />
      <div>
        <button className="btn" onClick={() => editLevel(level.id, (l) => void l.treasures.push(createTreasure()))}>
          + Add treasure
        </button>
      </div>
    </>
  );
}

function CutscenesTab({ level }: { level: Level }) {
  const edit = (id: string, patch: Partial<Cutscene>, mergeKey?: string) =>
    editLevel(
      level.id,
      (l) => {
        const target = l.cutscenes.find((x) => x.id === id);
        if (target) Object.assign(target, patch);
      },
      mergeKey,
    );
  return (
    <>
      <p className={styles.tip}>
        Short movies or picture sequences before or after the level. Write what happens and attach sketches or a video.
      </p>
      <SortableList
        className={styles.cards}
        items={level.cutscenes}
        onMove={(from, to) => editLevel(level.id, (l) => void (l.cutscenes = moveItem(l.cutscenes, from, to)))}
        renderItem={(c) => (
          <div className={styles.card}>
            <div className={styles.cardHead}>
              <input
                className={styles.titleInput}
                value={c.title}
                onChange={(e) => edit(c.id, { title: e.target.value }, `${c.id}.title`)}
              />
              <select
                className="select"
                style={{ width: 150, height: 30 }}
                value={c.position}
                onChange={(e) => edit(c.id, { position: e.target.value as Cutscene['position'] })}
              >
                <option value="before">Before the level</option>
                <option value="after">After the level</option>
              </select>
              <button
                className="btn ghost icon"
                title="Remove cutscene"
                onClick={() => editLevel(level.id, (l) => void (l.cutscenes = l.cutscenes.filter((x) => x.id !== c.id)))}
              >
                ×
              </button>
            </div>
            <TextArea
              label="Script"
              rows={5}
              value={c.script}
              placeholder="Shot by shot: what we see, what we hear, who says what…"
              onChange={(v) => edit(c.id, { script: v }, `${c.id}.script`)}
            />
            <MediaListPicker label="Pictures / video" value={c.assetIds} onChange={(ids) => edit(c.id, { assetIds: ids })} />
          </div>
        )}
      />
      <div>
        <button className="btn" onClick={() => editLevel(level.id, (l) => void l.cutscenes.push(createCutscene()))}>
          + Add cutscene
        </button>
      </div>
    </>
  );
}
