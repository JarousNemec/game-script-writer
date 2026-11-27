// Poznámky a nápady: volné myšlenky, otázky a úkoly, které ještě nemají místo v příběhu.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { IDEA_CATEGORIES, createIdea, type Idea, type IdeaCategory } from '../../../shared/src/index.ts';
import { DeleteEntityButton } from '../components/DeleteEntityButton.tsx';
import { SelectField } from '../components/Fields.tsx';
import { ListDetail } from '../components/ListDetail.tsx';
import { MarkdownView } from '../components/MarkdownView.tsx';
import { moveItem } from '../components/SortableList.tsx';
import { sectionPath } from '../lib/navigation.ts';
import { patchEntity, useProject, useProjectStore } from '../store/projectStore.ts';
import editorStyles from '../components/EntityEditor.module.scss';
import styles from './IdeasSection.module.scss';

const CATEGORY_LABELS: Record<IdeaCategory, string> = {
  idea: 'Idea',
  question: 'Question',
  todo: 'To do',
  research: 'Research',
  other: 'Other',
};

type BodyView = 'text' | 'markdown';
const VIEW_STORAGE_KEY = 'gsw.notes.view';

// Volba zobrazení se pamatuje v prohlížeči, ať se nemusí přepínat u každé poznámky.
function useBodyView(): [BodyView, (view: BodyView) => void] {
  const [view, setView] = useState<BodyView>(() =>
    localStorage.getItem(VIEW_STORAGE_KEY) === 'markdown' ? 'markdown' : 'text',
  );
  const change = (next: BodyView) => {
    localStorage.setItem(VIEW_STORAGE_KEY, next);
    setView(next);
  };
  return [view, change];
}

// Náhled do seznamu bez markdownových značek (#, **, odrážky…).
function plainPreview(body: string): string {
  return body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`~|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

export function IdeasSection() {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<IdeaCategory | ''>('');
  const selected = project.ideas.find((i) => i.id === itemId);

  // Připnuté nahoře; při filtru se neřadí přetažením (pořadí by nedávalo smysl).
  const visible = project.ideas
    .filter((i) => !filter || i.category === filter)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  return (
    <ListDetail
      title="Notes & ideas"
      intro="A place for anything you are thinking about – ideas, open questions, to-dos, research. Sort it out later."
      addLabel="Note"
      items={visible.map((i) => ({
        id: i.id,
        name: `${i.pinned ? '★ ' : ''}${i.done ? '✓ ' : ''}${i.name}`,
        subtitle: `${CATEGORY_LABELS[i.category]}${i.body ? ' · ' + plainPreview(i.body) : ''}`,
      }))}
      selectedId={selected?.id}
      itemPath={(id) => sectionPath(project.id, 'notes', id)}
      onAdd={() => {
        const idea = createIdea();
        if (filter) idea.category = filter;
        useProjectStore.getState().update((d) => void d.ideas.push(idea));
        navigate(sectionPath(project.id, 'notes', idea.id));
      }}
      onMove={
        filter || project.ideas.some((i) => i.pinned)
          ? undefined
          : (from, to) => useProjectStore.getState().update((d) => void (d.ideas = moveItem(d.ideas, from, to)))
      }
      listHeader={
        <select className="select" style={{ height: 30 }} value={filter} onChange={(e) => setFilter(e.target.value as IdeaCategory | '')}>
          <option value="">All categories</option>
          {IDEA_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      }
    >
      {selected && <IdeaDetail key={selected.id} idea={selected} />}
    </ListDetail>
  );
}

function IdeaDetail({ idea }: { idea: Idea }) {
  const project = useProject();
  const ref = { kind: 'idea' as const, id: idea.id };
  const [view, setView] = useBodyView();
  const set = <K extends keyof Idea>(field: K, value: Idea[K], merge = false) =>
    patchEntity<Idea>(ref, { [field]: value } as Partial<Idea>, merge ? `${idea.id}.${field}` : undefined);

  return (
    <div className={editorStyles.page} style={{ maxWidth: 820 }}>
      <div className={editorStyles.head}>
        <input
          className={editorStyles.nameInput}
          value={idea.name}
          placeholder="Title"
          onChange={(e) => set('name', e.target.value, true)}
        />
      </div>
      <div className="stack">
        <div className="row" style={{ gap: 16, alignItems: 'flex-end' }}>
          <div style={{ width: 200 }}>
            <SelectField
              label="Category"
              value={idea.category}
              options={IDEA_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
              onChange={(v) => set('category', v as IdeaCategory)}
            />
          </div>
          <label className="checkbox" style={{ height: 34 }}>
            <input type="checkbox" checked={idea.pinned} onChange={(e) => set('pinned', e.target.checked)} />
            Pinned
          </label>
          <label className="checkbox" style={{ height: 34 }}>
            <input type="checkbox" checked={idea.done} onChange={(e) => set('done', e.target.checked)} />
            Done
          </label>
        </div>
        <div className="field">
          <div className="section-title">
            <span className="label">Text</span>
            <div className="row">
              <button className={`btn small ${view === 'text' ? '' : 'ghost'}`} onClick={() => setView('text')}>
                Plain text
              </button>
              <button className={`btn small ${view === 'markdown' ? '' : 'ghost'}`} onClick={() => setView('markdown')}>
                Markdown
              </button>
            </div>
          </div>
          {view === 'text' ? (
            <textarea
              className="textarea"
              value={idea.body}
              rows={22}
              placeholder="Write freely… Markdown works too: # heading, **bold**, - list, | tables |"
              onChange={(e) => set('body', e.target.value, true)}
            />
          ) : (
            <div className={styles.rendered} onDoubleClick={() => setView('text')} title="Double-click to edit">
              <MarkdownView source={idea.body} emptyText="Empty note – switch to Plain text to write." />
            </div>
          )}
        </div>
        <p className="muted small">Created {new Date(idea.createdAt).toLocaleString()}</p>
        <div>
          <DeleteEntityButton entityRef={ref} name={idea.name} afterDeletePath={sectionPath(project.id, 'notes')} />
        </div>
      </div>
    </div>
  );
}
