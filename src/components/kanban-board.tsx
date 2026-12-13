import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@konnectere/ui';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { Board, Deal } from '../api/types';
import { useCrmT } from '../i18n/use-crm-t';
import { useFormat } from '../i18n/use-format';
import { stageBadgeVariant } from './bits';
import { crmPaths } from '../lib/paths';

export interface KanbanBoardProps {
  board: Board;
  /** Sin permiso de escritura el tablero es de sólo lectura (no se puede arrastrar ni mover). */
  canMove: boolean;
  canEdit: boolean;
  onMove: (deal: Deal, stageId: string) => void;
  onEdit: (deal: Deal) => void;
}

/**
 * Teclado: Espacio/Enter levanta la tarjeta, las flechas izquierda/derecha la llevan a la columna contigua,
 * Espacio/Enter la suelta y Esc cancela. Se calcula por orden de columnas (no por píxeles).
 */
function columnCoordinateGetter(
  stageIds: readonly string[],
  originOf: (id: string) => string | undefined,
): KeyboardCoordinateGetter {
  return (event, { active, context: { over, droppableRects, collisionRect } }) => {
    if (!active) return undefined;
    const delta = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    if (delta === 0) return undefined;
    event.preventDefault();
    const current = String(over?.id ?? originOf(String(active)) ?? '');
    const index = stageIds.indexOf(current);
    const nextId = stageIds[Math.min(stageIds.length - 1, Math.max(0, index + delta))];
    const rect = nextId ? droppableRects.get(nextId) : undefined;
    // Centra la tarjeta en la columna destino (las coordenadas son la esquina superior izquierda de la tarjeta).
    return rect
      ? { x: rect.left + rect.width / 2 - (collisionRect?.width ?? 0) / 2, y: rect.top + 24 }
      : undefined;
  };
}

function DealCard({
  deal,
  canMove,
  canEdit,
  stages,
  onMove,
  onEdit,
}: {
  deal: Deal;
  canMove: boolean;
  canEdit: boolean;
  stages: Board['columns'];
  onMove: KanbanBoardProps['onMove'];
  onEdit: KanbanBoardProps['onEdit'];
}) {
  const t = useCrmT();
  const fmt = useFormat();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: deal.id,
    disabled: !canMove,
  });
  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        setActivatorNodeRef(node);
      }}
      data-testid={`deal-card-${deal.id}`}
      aria-label={deal.title}
      className={`flex flex-col gap-2 rounded-md border border-border bg-card p-3 text-card-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-ring ${isDragging ? 'opacity-40' : ''}`}
      {...(canMove ? { ...attributes, ...listeners } : {})}
    >
      <span className="text-sm font-medium">{deal.title}</span>
      <span className="text-sm">{fmt.money(deal.amount, deal.currency)}</span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{deal.probability}%</Badge>
        {deal.company ? (
          <Link className="hover:underline" to={crmPaths.company(deal.company.id)}>
            {deal.company.name}
          </Link>
        ) : null}
        {deal.expectedCloseDate ? <span>{fmt.date(deal.expectedCloseDate)}</span> : null}
      </span>
      {canMove ? (
        <Select
          value={deal.stageId}
          onValueChange={(stageId) => stageId !== deal.stageId && onMove(deal, stageId)}
        >
          <SelectTrigger
            aria-label={t('deals.kanban.moveTo', { title: deal.title })}
            className="h-8 text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {stages.map(({ stage }) => (
              <SelectItem key={stage.id} value={stage.id}>
                {stage.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {canEdit ? (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => onEdit(deal)}>
          {t('common.edit')}
        </Button>
      ) : null}
    </li>
  );
}

function Column({
  column,
  index,
  ...cardProps
}: {
  column: Board['columns'][number];
  index: number;
  canMove: boolean;
  canEdit: boolean;
  stages: Board['columns'];
  onMove: KanbanBoardProps['onMove'];
  onEdit: KanbanBoardProps['onEdit'];
}) {
  const t = useCrmT();
  const { setNodeRef, isOver } = useDroppable({ id: column.stage.id });
  return (
    <section
      ref={setNodeRef}
      aria-label={column.stage.name}
      data-testid={`column-${column.stage.id}`}
      data-column-index={index}
      className={`flex w-72 shrink-0 flex-col gap-2 rounded-lg border border-border bg-muted/40 p-2 ${isOver ? 'ring-2 ring-ring' : ''}`}
    >
      <header className="flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold">{column.stage.name}</h3>
        <Badge variant={stageBadgeVariant(column.stage.kind)}>{column.count}</Badge>
      </header>
      <ul className="flex min-h-16 flex-col gap-2">
        {column.deals.map((deal) => (
          <DealCard key={deal.id} deal={deal} {...cardProps} />
        ))}
        {column.deals.length === 0 ? (
          <li className="px-1 text-xs text-muted-foreground">{t('deals.kanban.emptyColumn')}</li>
        ) : null}
      </ul>
    </section>
  );
}

function useBoardIndex(board: Board) {
  const stageIds = useMemo(() => board.columns.map((c) => c.stage.id), [board]);
  const dealsById = useMemo(() => {
    const map = new Map<string, Deal>();
    board.columns.forEach((c) => c.deals.forEach((d) => map.set(d.id, d)));
    return map;
  }, [board]);
  const stageName = useCallback(
    (id: unknown) => board.columns.find((c) => c.stage.id === id)?.stage.name ?? '',
    [board],
  );
  return { stageIds, dealsById, stageName };
}

function useAnnouncements(
  dealsById: Map<string, Deal>,
  stageName: (id: unknown) => string,
): Announcements {
  const t = useCrmT();
  return useMemo(() => {
    const title = (id: unknown) => dealsById.get(String(id))?.title ?? '';
    return {
      onDragStart: ({ active }) => t('deals.kanban.announce.start', { title: title(active.id) }),
      onDragOver: ({ active, over }) =>
        over
          ? t('deals.kanban.announce.over', { title: title(active.id), stage: stageName(over.id) })
          : undefined,
      onDragEnd: ({ active, over }) =>
        over
          ? t('deals.kanban.announce.end', { title: title(active.id), stage: stageName(over.id) })
          : t('deals.kanban.announce.cancel', { title: title(active.id) }),
      onDragCancel: ({ active }) => t('deals.kanban.announce.cancel', { title: title(active.id) }),
    };
  }, [t, dealsById, stageName]);
}

/** Tablero kanban por etapa con drag & drop accesible (puntero y teclado) y alternativa con selector. */
export function KanbanBoard({ board, canMove, canEdit, onMove, onEdit }: KanbanBoardProps) {
  const t = useCrmT();
  const [activeId, setActiveId] = useState<string | undefined>();
  const { stageIds, dealsById, stageName } = useBoardIndex(board);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: columnCoordinateGetter(stageIds, (id) => dealsById.get(id)?.stageId),
    }),
  );
  const announcements = useAnnouncements(dealsById, stageName);

  const handleEnd = (event: DragEndEvent) => {
    setActiveId(undefined);
    const deal = dealsById.get(String(event.active.id));
    const target = event.over ? String(event.over.id) : undefined;
    if (deal && target && target !== deal.stageId && stageIds.includes(target))
      onMove(deal, target);
  };

  const active = activeId ? dealsById.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t('deals.kanban.instructions') },
      }}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={handleEnd}
      onDragCancel={() => setActiveId(undefined)}
    >
      <div
        className="flex gap-3 overflow-x-auto pb-2"
        role="group"
        aria-label={board.pipeline.name}
      >
        {board.columns.map((column, index) => (
          <Column
            key={column.stage.id}
            column={column}
            index={index}
            canMove={canMove}
            canEdit={canEdit}
            stages={board.columns}
            onMove={onMove}
            onEdit={onEdit}
          />
        ))}
      </div>
      <DragOverlay>
        {active ? (
          <div className="rounded-md border border-border bg-card p-3 text-sm font-medium shadow-lg">
            {active.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
