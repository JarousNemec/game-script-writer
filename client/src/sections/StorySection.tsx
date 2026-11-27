// Příběh: strom Oblast → Level → Scéna vlevo, detail vybrané položky vpravo.
import { Link, useNavigate, useParams } from 'react-router';
import {
  createArea,
  createLevel,
  createScene,
  locateLevel,
  locateScene,
  type Project,
} from '../../../shared/src/index.ts';
import { KindDot } from '../components/KindBadge.tsx';
import { SortableList, moveItem } from '../components/SortableList.tsx';
import { sectionPath } from '../lib/navigation.ts';
import { useProject, useProjectStore } from '../store/projectStore.ts';
import { AreaDetail } from './story/AreaDetail.tsx';
import { LevelDetail } from './story/LevelDetail.tsx';
import { SceneDetail } from './story/SceneDetail.tsx';
import styles from './StorySection.module.scss';

const update = (recipe: (draft: Project) => void) => useProjectStore.getState().update(recipe);

export function StorySection() {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const path = (id?: string) => sectionPath(project.id, 'story', id);

  const selectedArea = project.areas.find((a) => a.id === itemId);
  const selectedLevel = itemId ? locateLevel(project, itemId) : undefined;
  const selectedScene = itemId ? locateScene(project, itemId) : undefined;
  // Rozbalená je oblast/level, ve kterém je výběr.
  const activeAreaId = selectedArea?.id ?? selectedLevel?.area.id ?? selectedScene?.area.id;
  const activeLevelId = selectedLevel?.level.id ?? selectedScene?.level.id;

  const addArea = () => {
    const area = createArea(`Area ${project.areas.length + 1}`);
    update((d) => void d.areas.push(area));
    navigate(path(area.id));
  };

  const addLevel = (areaId: string) => {
    const level = createLevel();
    update((d) => {
      const area = d.areas.find((a) => a.id === areaId);
      if (!area) return;
      level.name = `Level ${area.levels.length + 1}`;
      area.levels.push(level);
    });
    navigate(path(level.id));
  };

  const addScene = (levelId: string) => {
    const scene = createScene();
    update((d) => {
      const level = locateLevel(d, levelId)?.level;
      if (!level) return;
      scene.name = `Scene ${level.scenes.length + 1}`;
      level.scenes.push(scene);
    });
    navigate(path(scene.id));
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.tree}>
        <div className={styles.treeHead}>
          <h2>Story</h2>
          <button className="btn primary small" onClick={addArea}>
            + Area
          </button>
        </div>
        <p className="muted small" style={{ padding: '0 4px' }}>
          Your game in order: areas of the world map, their levels, and the scenes that happen in each level.
        </p>
        <div className={styles.treeBody}>
          {project.areas.length === 0 && <p className="empty small">No areas yet. Start with “+ Area”.</p>}
          <SortableList
            items={project.areas}
            onMove={(from, to) => update((d) => void (d.areas = moveItem(d.areas, from, to)))}
            renderItem={(area, areaIndex) => (
              <div>
                <Link to={path(area.id)} className={`${styles.node} ${styles.area} ${itemId === area.id ? styles.selected : ''}`}>
                  <KindDot kind="area" />
                  <span className={styles.nodeName}>
                    {areaIndex + 1}. {area.name || '(unnamed area)'}
                  </span>
                  <span className={styles.count}>{area.levels.length}</span>
                </Link>
                {activeAreaId === area.id && (
                  <div className={styles.children}>
                    <SortableList
                      items={area.levels}
                      onMove={(from, to) =>
                        update((d) => {
                          const a = d.areas.find((x) => x.id === area.id);
                          if (a) a.levels = moveItem(a.levels, from, to);
                        })
                      }
                      renderItem={(level, levelIndex) => (
                        <div>
                          <Link
                            to={path(level.id)}
                            className={`${styles.node} ${itemId === level.id ? styles.selected : ''}`}
                          >
                            <KindDot kind="level" />
                            <span className={styles.nodeName}>
                              {areaIndex + 1}-{levelIndex + 1} {level.name || '(unnamed level)'}
                            </span>
                            <span className={styles.count}>{level.scenes.length}</span>
                          </Link>
                          {activeLevelId === level.id && (
                            <div className={styles.children}>
                              <SortableList
                                items={level.scenes}
                                onMove={(from, to) =>
                                  update((d) => {
                                    const l = locateLevel(d, level.id)?.level;
                                    if (l) l.scenes = moveItem(l.scenes, from, to);
                                  })
                                }
                                renderItem={(scene) => (
                                  <Link
                                    to={path(scene.id)}
                                    className={`${styles.node} ${itemId === scene.id ? styles.selected : ''}`}
                                  >
                                    <KindDot kind="scene" />
                                    <span className={styles.nodeName}>{scene.name || '(unnamed scene)'}</span>
                                  </Link>
                                )}
                              />
                              <button className={styles.addNode} onClick={() => addScene(level.id)}>
                                + Scene
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    />
                    <button className={styles.addNode} onClick={() => addLevel(area.id)}>
                      + Level
                    </button>
                  </div>
                )}
              </div>
            )}
          />
        </div>
      </aside>
      <section className={styles.detail}>
        {selectedArea && <AreaDetail area={selectedArea} onAddLevel={() => addLevel(selectedArea.id)} />}
        {selectedLevel && (
          <LevelDetail area={selectedLevel.area} level={selectedLevel.level} onAddScene={() => addScene(selectedLevel.level.id)} />
        )}
        {selectedScene && <SceneDetail area={selectedScene.area} level={selectedScene.level} scene={selectedScene.scene} />}
        {!selectedArea && !selectedLevel && !selectedScene && <StoryOverview />}
      </section>
    </div>
  );
}

// Bez výběru: přehled celého příběhu na jedné stránce, jako obsah knihy.
function StoryOverview() {
  const project = useProject();
  const path = (id: string) => sectionPath(project.id, 'story', id);
  return (
    <div className={styles.overview}>
      <h1>Story outline</h1>
      <p className="muted">
        A linear story: the player goes through areas and their levels in this order. Each level can have an intro and outro text,
        scenes with dialogue, challenges, treasures, enemies, a boss and cutscenes.
      </p>
      {project.areas.length === 0 && <p className="empty">Nothing here yet – add your first area on the left.</p>}
      {project.areas.map((area, ai) => (
        <div key={area.id} className={styles.outlineArea}>
          <h2>
            <Link to={path(area.id)}>
              {ai + 1}. {area.name || '(unnamed area)'}
            </Link>
          </h2>
          {area.description && <p className="muted">{area.description}</p>}
          <ol className={styles.outlineLevels}>
            {area.levels.map((level) => (
              <li key={level.id}>
                <Link to={path(level.id)}>{level.name || '(unnamed level)'}</Link>
                {level.description && <span className="muted"> – {level.description}</span>}
                {level.scenes.length > 0 && (
                  <ul>
                    {level.scenes.map((scene) => (
                      <li key={scene.id}>
                        <Link to={path(scene.id)}>{scene.name || '(unnamed scene)'}</Link>
                        {scene.description && <span className="muted"> – {scene.description}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
