import { slotOf } from '../../domain/schedule';
import { useTimeText } from '../common/useTimeText';
import { haptic } from '../../data/settingsStore';
import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ItineraryItem, LocalDate } from '@trippocket/shared';
import { GripVertical, Square, SquareCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { itemRepo } from '../../data/repositories/itemRepo';
import { cn } from '../../shared/lib/cn';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { KIND_ICON } from './itemKinds';
import { MultiPickBar } from './MultiPickBar';

/** 컨테이너 id: 날짜 또는 'wish' */
const WISH = 'wish';
const containerOf = (date: LocalDate | null) => date ?? WISH;
const dateOf = (container: string): LocalDate | null => (container === WISH ? null : container);

type Columns = Record<string, string[]>;

export interface EditModeListProps {
  /** 보여줄 날 (null = 가고 싶은 곳) — 현재 Day 칩 필터를 따른다 */
  sections: Array<{ date: LocalDate | null; index: number; color: string }>;
  items: ItineraryItem[];
  /** 여행의 모든 날 (여러 개 골라 옮길 곳) */
  days?: LocalDate[];
  /** 그날 보이는 대안 플랜 — 옮긴 일정이 그 플랜에 들어가 바로 보이게 */
  planOn?: (date: LocalDate | null) => string | undefined;
}

function buildColumns(
  sections: EditModeListProps['sections'],
  items: ItineraryItem[],
  days: readonly LocalDate[] | undefined,
): Columns {
  const cols: Columns = {};
  for (const s of sections) cols[containerOf(s.date)] = [];
  for (const it of items) cols[containerOf(days ? slotOf(it.date, days) : it.date)]?.push(it.id);
  return cols;
}

/**
 * S-13 편집 모드: 손잡이(⠿)를 끌어 같은 날·다른 날로 옮긴다 (dnd-kit).
 * 이 화면은 편집 모드에 들어갈 때만 불러온다 (번들 크기).
 * 놓는 순간 옮긴 일정 하나만 저장한다 (itemRepo.move).
 */
export default function EditModeList({ sections, items, days, planOn }: EditModeListProps) {
  const { t } = useTranslation();
  const [columns, setColumns] = useState<Columns>(() => buildColumns(sections, items, days));
  const dragging = useRef(false);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  // 실험실 "여러 개 골라 옮기기" (multiPick, 2026-12-22): 줄 끝 체크 칸, 아래 줄에서 다른 날로 한 번에
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // 드래그 중이 아닐 때만 저장소 변경을 반영한다 (끄는 도중 목록이 튀지 않게).
  // 부모가 다시 그릴 때마다 sections 배열이 새로 와서, 실제 날·순서가 바뀔 때만 맞춘다
  const layout = JSON.stringify(buildColumns(sections, items, days));
  useEffect(() => {
    if (!dragging.current) setColumns(JSON.parse(layout) as Columns);
  }, [layout]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = (id: UniqueIdentifier): string | undefined => {
    const key = String(id);
    if (key in columns) return key;
    return Object.keys(columns).find((c) => columns[c]?.includes(key));
  };

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const from = findContainer(active.id);
    const to = findContainer(over.id);
    if (!from || !to || from === to) return;
    // 다른 날 위로 지나가면 그 날 목록으로 옮겨 보여준다
    setColumns((prev) => {
      const source = (prev[from] ?? []).filter((id) => id !== active.id);
      const target = [...(prev[to] ?? [])];
      const overIndex = target.indexOf(String(over.id));
      target.splice(overIndex >= 0 ? overIndex : target.length, 0, String(active.id));
      return { ...prev, [from]: source, [to]: target };
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    dragging.current = false;
    const container = findContainer(active.id);
    if (!over || !container) {
      setColumns(buildColumns(sections, items, days));
      return;
    }
    let column = columns[container] ?? [];
    const overIndex = column.indexOf(String(over.id));
    const activeIndex = column.indexOf(String(active.id));
    if (overIndex >= 0 && overIndex !== activeIndex) {
      column = arrayMove(column, activeIndex, overIndex);
      setColumns((prev) => ({ ...prev, [container]: column }));
    }
    const item = byId.get(String(active.id));
    const index = column.indexOf(String(active.id));
    const date = dateOf(container);
    const slot = item && days ? slotOf(item.date, days) : (item?.date ?? null);
    const original = item
      ? (buildColumns(sections, items, days)[containerOf(slot)] ?? []).indexOf(item.id)
      : -1;
    // 기간 밖 일정을 가고 싶은 곳 안에서 끌어도 날짜는 그대로 — 자리는 날짜순이라 되돌린다
    if (item && item.date !== slot && date === null) {
      setColumns(buildColumns(sections, items, days));
      return;
    }
    // 같은 칸에 보이는 기간 밖 일정은 순서에서 빼고 센다
    const place =
      date === null
        ? column.slice(0, index).filter((id) => byId.get(id)?.date == null).length
        : index;
    if (item && (slot !== date || original !== index)) {
      void itemRepo
        .move(item.id, date, place, { among: column, planId: planOn?.(date) })
        .catch((e: unknown) => {
          // 저장 못 했으면 화면도 원래 자리로 (안내는 App이 한다)
          setColumns(buildColumns(sections, items, days));
          throw e;
        });
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={() => {
        dragging.current = true;
        haptic();
      }}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        dragging.current = false;
        setColumns(buildColumns(sections, items, days));
      }}
      accessibility={{
        screenReaderInstructions: { draggable: t('edit.srInstructions') },
        announcements: {
          onDragStart: ({ active }) =>
            t('edit.srPicked', { title: byId.get(String(active.id))?.title ?? '' }),
          onDragOver: () => undefined,
          onDragEnd: ({ active }) =>
            t('edit.srDropped', { title: byId.get(String(active.id))?.title ?? '' }),
          onDragCancel: () => t('edit.srCancelled'),
        },
      }}
    >
      <div className="flex flex-col gap-6">
        {sections.map((s) => {
          const id = containerOf(s.date);
          const title = s.date
            ? t('plan.dayHeader', { n: s.index + 1, date: formatMonthDay(s.date) })
            : t('plan.wishlist');
          return (
            <DayColumn key={id} id={id} title={title} empty={(columns[id] ?? []).length === 0}>
              <SortableContext items={columns[id] ?? []} strategy={verticalListSortingStrategy}>
                {(columns[id] ?? []).map((itemId, i) => {
                  const item = byId.get(itemId);
                  return item ? (
                    <SortableRow
                      key={itemId}
                      item={item}
                      n={i + 1}
                      color={s.color}
                      picked={picked.has(itemId)}
                      onPick={() => togglePick(itemId)}
                    />
                  ) : null;
                })}
              </SortableContext>
            </DayColumn>
          );
        })}
      </div>
      {picked.size > 0 && (
        <MultiPickBar
          planOn={planOn}
          ids={[...picked]}
          items={items}
          days={days ?? sections.flatMap((x) => (x.date ? [x.date] : []))}
          onDone={() => setPicked(new Set())}
        />
      )}
    </DndContext>
  );
}

function DayColumn({
  id,
  title,
  empty,
  children,
}: {
  id: string;
  title: string;
  empty: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  // 빈 날에도 놓을 수 있게 날 전체를 놓는 자리로
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h2 className="tabular text-title-2">{title}</h2>
      <ol
        ref={setNodeRef}
        className={cn(
          'flex min-h-14 flex-col gap-1 rounded-card p-1 transition-colors',
          isOver ? 'bg-primary-weak' : 'bg-bg-subtle',
        )}
      >
        {children}
        {empty && (
          <li aria-hidden="true" className="px-3 py-3 text-caption text-fg-muted">
            {t('edit.dropHere')}
          </li>
        )}
      </ol>
    </section>
  );
}

function SortableRow({
  item,
  n,
  color,
  picked,
  onPick,
}: {
  item: ItineraryItem;
  n: number;
  color: string;
  /** 여러 개 고르기를 켰을 때만 (undefined면 체크 칸 없음) */
  picked?: boolean | undefined;
  onPick: () => void;
}) {
  const { time, wide } = useTimeText();
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  const Icon = KIND_ICON[item.kind];
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-center gap-2 rounded-btn bg-surface py-1.5 pr-3 pl-1 shadow-card',
        isDragging && 'relative z-10 scale-[1.02] shadow-lg',
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={t('edit.handle', { title: item.title })}
        className="grid size-11 shrink-0 cursor-grab touch-none place-items-center text-fg-muted active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" className="size-5" />
      </button>
      {/* 노선 역 점 (docs/29 §4.1) — 일정 화면과 같은 모양, 번호는 진한 노선 색 */}
      <span
        aria-hidden="true"
        className="grid size-6 shrink-0 place-items-center rounded-full border-[3px] bg-surface font-mono text-micro leading-none"
        style={{
          borderColor: color,
          color: color.replace(/^var\(--tp-day-(\d+)\)$/, 'var(--tp-day-$1-ink)'),
        }}
      >
        {n}
      </span>
      <span className={cn('tabular shrink-0 text-caption text-fg-sub', wide ? 'w-16' : 'w-11')}>
        {time(item.startTime) ?? '—'}
      </span>
      <span className="min-w-0 flex-1 truncate text-body-2 font-medium">{item.title}</span>
      <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      {picked !== undefined && (
        <button
          type="button"
          role="checkbox"
          aria-checked={picked}
          aria-label={t('multiPick.pick', { title: item.title })}
          onClick={onPick}
          className="-my-1.5 -mr-3 grid size-11 shrink-0 place-items-center"
        >
          {picked ? (
            <SquareCheck aria-hidden="true" className="size-5 text-primary" />
          ) : (
            <Square aria-hidden="true" className="size-5 text-fg-muted" />
          )}
        </button>
      )}
    </li>
  );
}
