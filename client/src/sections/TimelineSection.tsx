// Časová osa světa: události v pořadí (i ty, které se ve hře nehrají – minulost, pozadí).
import { useNavigate, useParams } from 'react-router';
import { allScenes, createTimelineEvent, type TimelineEvent } from '../../../shared/src/index.ts';
import { EntityEditor } from '../components/EntityEditor.tsx';
import { EntityMultiSelect, EntitySelect } from '../components/EntitySelect.tsx';
import { TextField } from '../components/Fields.tsx';
import { ListDetail } from '../components/ListDetail.tsx';
import { moveItem } from '../components/SortableList.tsx';
import { sectionPath } from '../lib/navigation.ts';
import { patchEntity, useProject, useProjectStore } from '../store/projectStore.ts';

export function TimelineSection() {
  const project = useProject();
  const { itemId } = useParams();
  const navigate = useNavigate();
  const selected = project.timeline.find((e) => e.id === itemId);

  return (
    <ListDetail
      title="Timeline"
      intro="The history of your world in order – also events that happen before the game or off-screen. Drag events to reorder."
      addLabel="Event"
      items={project.timeline.map((e, i) => ({
        id: e.id,
        name: e.name,
        subtitle: e.timeLabel || `#${i + 1}`,
        leading: <span className="badge">{i + 1}</span>,
      }))}
      selectedId={selected?.id}
      itemPath={(id) => sectionPath(project.id, 'timeline', id)}
      onAdd={() => {
        const event = createTimelineEvent();
        useProjectStore.getState().update((d) => void d.timeline.push(event));
        navigate(sectionPath(project.id, 'timeline', event.id));
      }}
      onMove={(from, to) => useProjectStore.getState().update((d) => void (d.timeline = moveItem(d.timeline, from, to)))}
    >
      {selected && <EventDetail event={selected} />}
    </ListDetail>
  );
}

function EventDetail({ event }: { event: TimelineEvent }) {
  const project = useProject();
  const ref = { kind: 'event' as const, id: event.id };
  const set = <K extends keyof TimelineEvent>(field: K, value: TimelineEvent[K], merge = false) =>
    patchEntity<TimelineEvent>(ref, { [field]: value } as Partial<TimelineEvent>, merge ? `${event.id}.${field}` : undefined);
  const hasScenes = allScenes(project).length > 0;

  return (
    <EntityEditor
      key={event.id}
      entityRef={ref}
      entity={event}
      afterDeletePath={sectionPath(project.id, 'timeline')}
      descriptionPlaceholder="What happened? Who was involved and what were the consequences?"
      header={
        <div className="grid-2">
          <TextField
            label="When"
            value={event.timeLabel}
            placeholder="e.g. 10 years ago, day 3, after level 2"
            onChange={(v) => set('timeLabel', v, true)}
          />
          <EntitySelect label="Where" kind="place" value={event.placeId} onChange={(id) => set('placeId', id)} />
        </div>
      }
    >
      <EntityMultiSelect
        label="Characters involved"
        kind="character"
        value={event.characterIds}
        onChange={(ids) => set('characterIds', ids)}
      />
      {hasScenes ? (
        <EntityMultiSelect label="Shown in scenes" kind="scene" value={event.sceneIds} onChange={(ids) => set('sceneIds', ids)} />
      ) : (
        <p className="muted small">When you write scenes in Story, you can link this event to the scenes that show it.</p>
      )}
    </EntityEditor>
  );
}
