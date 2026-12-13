import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ProblemError } from '@konnectere/contracts';
import { usePermission } from '@konnectere/auth-web';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from '@konnectere/ui';
import { useState } from 'react';
import { useCrm, useInvalidate, usePipelines } from '../api/hooks';
import type { Pipeline, Stage } from '../api/types';
import { DeleteConfirm } from '../components/row-actions';
import { stageBadgeVariant } from '../components/bits';
import { EntityForm } from '../components/entity-form';
import { stageSchema, type StageValues } from '../forms/schemas';
import { useCrmT } from '../i18n/use-crm-t';
import { PERM } from '../lib/permissions';

interface StageRowProps {
  stage: Stage;
  index: number;
  last: boolean;
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  onEdit: (stage: Stage) => void;
  onDelete: (stage: Stage) => void;
}

function StageActions({
  stage,
  index,
  last,
  onMove,
  onEdit,
  onDelete,
}: Omit<StageRowProps, 'disabled'>) {
  const t = useCrmT();
  return (
    <span className="flex gap-1">
      <Button
        size="sm"
        variant="ghost"
        disabled={index === 0}
        aria-label={t('pipelines.moveUp', { name: stage.name })}
        onClick={() => onMove(index, index - 1)}
      >
        ↑
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={last}
        aria-label={t('pipelines.moveDown', { name: stage.name })}
        onClick={() => onMove(index, index + 1)}
      >
        ↓
      </Button>
      <Button size="sm" variant="ghost" onClick={() => onEdit(stage)}>
        {t('common.edit')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => onDelete(stage)}>
        {t('common.delete')}
      </Button>
    </span>
  );
}

function StageRow({ disabled, ...actions }: StageRowProps) {
  const t = useCrmT();
  const { stage } = actions;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({
      id: stage.id,
      disabled,
    });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex items-center gap-3 rounded-md border border-border bg-card p-3"
    >
      {disabled ? null : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          aria-label={t('pipelines.dragHandle', { name: stage.name })}
          className="cursor-grab rounded px-1 text-muted-foreground"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
      )}
      <span className="flex-1 font-medium">{stage.name}</span>
      <Badge variant="outline">{stage.defaultProbability}%</Badge>
      <Badge variant={stageBadgeVariant(stage.kind)}>{t(`pipelines.kinds.${stage.kind}`)}</Badge>
      {disabled ? null : <StageActions {...actions} />}
    </li>
  );
}

const stageValues = (stage?: Stage): StageValues => ({
  name: stage?.name ?? '',
  defaultProbability: String(stage?.defaultProbability ?? 0),
  kind: stage?.kind ?? 'OPEN',
});

interface StageFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pipeline: Pipeline;
  editing: Stage | undefined;
}

function StageForm({ open, onOpenChange, pipeline, editing }: StageFormProps) {
  const t = useCrmT();
  const client = useCrm();
  const invalidate = useInvalidate();
  return (
    <EntityForm<StageValues>
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t('pipelines.editStage') : t('pipelines.addStage')}
      schema={stageSchema(t)}
      defaultValues={stageValues(editing)}
      fields={[
        { name: 'name', label: t('pipelines.fields.name'), kind: 'text' },
        { name: 'defaultProbability', label: t('pipelines.fields.probability'), kind: 'number' },
        {
          name: 'kind',
          label: t('pipelines.fields.kind'),
          kind: 'select',
          options: (['OPEN', 'WON', 'LOST'] as const).map((k) => ({
            value: k,
            label: t(`pipelines.kinds.${k}`),
          })),
        },
      ]}
      onSubmit={async (v) => {
        const body = {
          name: v.name,
          defaultProbability: Number(v.defaultProbability),
          kind: v.kind,
        };
        if (editing)
          await client.pipelines.updateStage(pipeline.id, editing.id, editing.version, body);
        else await client.pipelines.addStage(pipeline.id, body);
        await invalidate('pipelines', 'dashboard');
      }}
      onReload={async () => {
        await invalidate('pipelines');
        const fresh = (await client.pipelines.list())
          .find((p) => p.id === pipeline.id)
          ?.stages.find((s) => s.id === editing?.id);
        return fresh ? stageValues(fresh) : undefined;
      }}
    />
  );
}

interface PipelineTabsProps {
  pipelines: Pipeline[];
  selectedId: string;
  onSelect: (id: string) => void;
}

function PipelineTabs({ pipelines, selectedId, onSelect }: PipelineTabsProps) {
  const t = useCrmT();
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      role="tablist"
      aria-label={t('pipelines.title')}
    >
      {pipelines.map((p) => (
        <Button
          key={p.id}
          role="tab"
          aria-selected={p.id === selectedId}
          variant={p.id === selectedId ? 'default' : 'outline'}
          size="sm"
          onClick={() => onSelect(p.id)}
        >
          {p.name}
          {p.isDefault ? ` · ${t('pipelines.default')}` : ''}
        </Button>
      ))}
    </div>
  );
}

/** Ejecuta una acción sobre pipelines: refresca las consultas y expone el error del servidor. */
function usePipelineAction() {
  const t = useCrmT();
  const invalidate = useInvalidate();
  const [error, setError] = useState<string | undefined>();
  const run = async (action: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await action();
      await invalidate('pipelines', 'dashboard', 'deals');
    } catch (e) {
      setError(
        e instanceof ProblemError
          ? (e.problem.detail ?? e.problem.title)
          : t('common.unexpectedError'),
      );
    }
  };
  return { error, run };
}

interface StageListProps {
  pipeline: Pipeline;
  canWrite: boolean;
  run: (action: () => Promise<unknown>) => Promise<void>;
  onEdit: (stage: Stage) => void;
  onDelete: (stage: Stage) => void;
}

function StageList({ pipeline, canWrite, run, onEdit, onDelete }: StageListProps) {
  const t = useCrmT();
  const client = useCrm();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= pipeline.stages.length) return;
    const ids = arrayMove(pipeline.stages, from, to).map((s) => s.id);
    void run(() => client.pipelines.reorder(pipeline.id, ids));
  };
  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    const from = pipeline.stages.findIndex((s) => s.id === event.active.id);
    const to = pipeline.stages.findIndex((s) => s.id === event.over?.id);
    reorder(from, to);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext
        items={pipeline.stages.map((s) => s.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol className="flex flex-col gap-2" aria-label={t('pipelines.stages')}>
          {pipeline.stages.map((stage, index) => (
            <StageRow
              key={stage.id}
              stage={stage}
              index={index}
              last={index === pipeline.stages.length - 1}
              disabled={!canWrite}
              onMove={reorder}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function PipelineDetail({
  pipeline,
  canWrite,
  run,
}: {
  pipeline: Pipeline;
  canWrite: boolean;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useCrmT();
  const client = useCrm();
  const [editing, setEditing] = useState<Stage | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Stage | undefined>();
  return (
    <>
      {canWrite && !pipeline.isDefault ? (
        <div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void run(() =>
                client.pipelines.update(pipeline.id, pipeline.version, { isDefault: true }),
              )
            }
          >
            {t('pipelines.makeDefault')}
          </Button>
        </div>
      ) : null}
      <StageList
        pipeline={pipeline}
        canWrite={canWrite}
        run={run}
        onEdit={(s) => {
          setEditing(s);
          setFormOpen(true);
        }}
        onDelete={setDeleting}
      />
      {canWrite ? (
        <div>
          <Button
            onClick={() => {
              setEditing(undefined);
              setFormOpen(true);
            }}
          >
            {t('pipelines.addStage')}
          </Button>
        </div>
      ) : null}
      <StageForm open={formOpen} onOpenChange={setFormOpen} pipeline={pipeline} editing={editing} />
      <DeleteConfirm
        target={deleting}
        label={(stage) => stage.name}
        onClose={() => setDeleting(undefined)}
        onDelete={(stage) => run(() => client.pipelines.removeStage(pipeline.id, stage.id))}
      />
    </>
  );
}

/** Configuración de pipelines y etapas (ordenables con arrastre, teclado o botones). */
export function PipelinesPage() {
  const t = useCrmT();
  const client = useCrm();
  const canWrite = usePermission(PERM.pipelinesWrite);
  const query = usePipelines();
  const [selected, setSelected] = useState<string | undefined>();
  const { error, run } = usePipelineAction();

  const pipelines = query.data ?? [];
  const pipeline: Pipeline | undefined = pipelines.find((p) => p.id === selected) ?? pipelines[0];

  if (query.isLoading) return <Skeleton className="m-6 h-40" />;
  if (query.isError)
    return <ErrorState title={t('common.loadError')} onRetry={() => void query.refetch()} />;

  return (
    <section className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t('pipelines.title')}
        description={t('pipelines.description')}
        actions={
          canWrite ? (
            <Button
              variant="outline"
              onClick={() =>
                void run(() =>
                  client.pipelines.create({
                    name: t('pipelines.newName', { n: pipelines.length + 1 }),
                  }),
                )
              }
            >
              {t('pipelines.new')}
            </Button>
          ) : null
        }
      />
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {pipeline ? (
        <>
          <PipelineTabs pipelines={pipelines} selectedId={pipeline.id} onSelect={setSelected} />
          <PipelineDetail pipeline={pipeline} canWrite={canWrite} run={run} />
        </>
      ) : (
        <EmptyState
          title={t('pipelines.emptyTitle')}
          description={t('pipelines.emptyDescription')}
        />
      )}
    </section>
  );
}
