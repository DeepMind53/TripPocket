import { haptic } from '../../data/settingsStore';
import { useLab } from '../../data/labsStore';
import {
  closestCorners,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDndContext,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Check, ChevronDown, Ellipsis, GripVertical, Trash2, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { BottomSheet, Button } from '../../shared/ui';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import type { DraftItem } from './useChecklistDraft';

const GROUP = 'group:';
const SINGLE = 'single';

export interface ChecklistBoardProps {
  items: DraftItem[];
  /** 준비물: 카테고리 순서. 할 일: undefined (묶음 없이 한 줄) */
  categories?: string[] | undefined;
  onToggle: (key: string) => void;
  onRemove: (key: string) => void;
  onRemoveGroup?: ((name: string) => void) | undefined;
  /** 드래그 결과 (카테고리가 바뀐 항목 포함) 전체 목록 */
  onReorder: (items: DraftItem[]) => void;
  /** 보기 전용 여행: 체크·삭제·옮기기 없이 보기만 */
  readOnly?: boolean;
}

/**
 * 준비물·할 일 목록. 손잡이(⠿)를 끌어 같은 그룹 안 순서를 바꾸거나 다른 그룹으로 옮긴다.
 * 결과는 초안에만 반영되고 [저장]해야 저장된다.
 */
export function ChecklistBoard({
  items,
  categories,
  onToggle,
  onRemove,
  onRemoveGroup,
  onReorder,
  readOnly = false,
}: ChecklistBoardProps) {
  const { t } = useTranslation();
  // 그룹 [⋯] 메뉴 — 지우기는 메뉴 안에 (docs/31 A3: 접기 화살표 옆 휴지통을 잘못 누르기 쉬움)
  const [menu, setMenu] = useState<string | null>(null);
  const grouped = categories !== undefined;
  // 실험실 "챙긴 것 아래로" (2026-12-24 5차): 보이는 순서만 — 챙긴 것은 분류 아래 "챙김 N개"로 접는다
  const sinkOn = useLab('checkedSink') && grouped;
  const [openSunk, setOpenSunk] = useState<ReadonlySet<string>>(new Set());
  const containers = grouped ? categories.map((c) => GROUP + c) : [SINGLE];
  const itemsOf = (container: string) =>
    container === SINGLE ? items : items.filter((i) => GROUP + (i.category ?? '') === container);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const containerOf = (id: string) =>
    containers.includes(id)
      ? id
      : grouped
        ? GROUP + (items.find((i) => i.key === id)?.category ?? '')
        : SINGLE;

  /** 그룹 순서대로 다시 이어 붙인다 */
  const flatten = (list: DraftItem[]) =>
    grouped ? categories.flatMap((c) => list.filter((i) => i.category === c)) : list;

  function onDragOver({ active, over }: DragOverEvent) {
    if (!grouped || !over) return;
    const from = containerOf(String(active.id));
    const to = containerOf(String(over.id));
    if (from === to) return;
    // 다른 그룹 위로 지나가면 그 그룹으로 옮겨 보여준다
    const category = to.slice(GROUP.length);
    const moved = items.map((i) => (i.key === active.id ? { ...i, category } : i));
    const without = moved.filter((i) => i.key !== active.id);
    const target = moved.find((i) => i.key === active.id) as DraftItem;
    const overIndex = without.findIndex((i) => i.key === over.id);
    const next =
      overIndex >= 0
        ? [...without.slice(0, overIndex), target, ...without.slice(overIndex)]
        : [...without, target];
    onReorder(flatten(next));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.key === active.id);
    const to = items.findIndex((i) => i.key === over.id);
    if (from < 0 || to < 0) return;
    if (grouped && items[from]?.category !== items[to]?.category) return;
    onReorder(flatten(arrayMove(items, from, to)));
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={() => haptic()}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: t('edit.srInstructions') },
        announcements: {
          onDragStart: ({ active }) =>
            t('edit.srPicked', { title: items.find((i) => i.key === active.id)?.text ?? '' }),
          onDragOver: () => undefined,
          onDragEnd: ({ active }) =>
            t('edit.srDropped', { title: items.find((i) => i.key === active.id)?.text ?? '' }),
          onDragCancel: () => t('edit.srCancelled'),
        },
      }}
    >
      <div className="flex flex-col rounded-card border border-line bg-surface px-3">
        {containers.map((id) => {
          const list = itemsOf(id);
          const name = id === SINGLE ? '' : id.slice(GROUP.length);
          const sunk = sinkOn ? list.filter((i) => i.checked) : [];
          const sunkOpen = openSunk.has(id);
          const shown = sinkOn
            ? [...list.filter((i) => !i.checked), ...(sunkOpen ? sunk : [])]
            : list;
          const body = (
            <SortableContext items={shown.map((i) => i.key)} strategy={verticalListSortingStrategy}>
              <DropList id={id} empty={shown.length === 0}>
                {shown.map((i) => (
                  <Row
                    key={i.key}
                    item={i}
                    onToggle={() => onToggle(i.key)}
                    onRemove={() => onRemove(i.key)}
                    readOnly={readOnly}
                  />
                ))}
              </DropList>
              {sunk.length > 0 && (
                <button
                  type="button"
                  aria-expanded={sunkOpen}
                  onClick={() =>
                    setOpenSunk((cur) => {
                      const next = new Set(cur);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    })
                  }
                  className="flex min-h-11 w-full items-center gap-1.5 pl-3 text-left text-caption font-medium text-fg-muted"
                >
                  <Check aria-hidden="true" className="size-4 text-success" />
                  {t('lab5.sunk', { n: sunk.length })}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'size-4 transition-transform ease-soft',
                      sunkOpen && 'rotate-180',
                    )}
                  />
                </button>
              )}
            </SortableContext>
          );
          if (!grouped) return <div key={id}>{body}</div>;
          const done = list.filter((i) => i.checked).length;
          return (
            // 빈 그룹은 처음에 접어 둔다 (docs/31 A3) — 항목이 생기면 펼침
            <details
              key={id}
              open={list.length > 0}
              className="group border-b border-line last:border-b-0"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 pr-0 pl-1">
                <span className="min-w-0 flex-1 truncate text-body-2 font-semibold text-fg-sub">
                  {name}
                </span>
                <span
                  className={cn(
                    'tabular shrink-0 text-caption',
                    list.length > 0 && done === list.length ? 'text-success' : 'text-fg-muted',
                  )}
                >
                  {done}/{list.length}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 shrink-0 text-fg-muted transition-transform group-open:rotate-180"
                />
                {onRemoveGroup && !readOnly && (
                  <button
                    type="button"
                    aria-label={t('checklist.groupMenu', { name })}
                    onClick={(e) => {
                      e.preventDefault();
                      setMenu(name);
                    }}
                    className="grid size-11 shrink-0 place-items-center text-fg-muted"
                  >
                    <Ellipsis aria-hidden="true" className="size-4" />
                  </button>
                )}
              </summary>
              <div className="pb-2">{body}</div>
            </details>
          );
        })}
      </div>
      <BottomSheet
        open={menu !== null}
        onOpenChange={(o) => !o && setMenu(null)}
        title={menu ?? ''}
      >
        <Button
          variant="dangerSoft"
          fullWidth
          leading={<Trash2 aria-hidden="true" className="size-4" />}
          onClick={() => {
            if (menu !== null) onRemoveGroup?.(menu);
            setMenu(null);
          }}
        >
          {t('checklist.groupDelete', { name: menu ?? '' })}
        </Button>
      </BottomSheet>
    </DndContext>
  );
}

function DropList({ id, empty, children }: { id: string; empty: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  // 빈 그룹에도 끌어 놓을 수 있게 그룹 전체를 놓는 자리로
  // 안내 칸은 끄는 동안만 (빈 기본 분류마다 큰 칸이 보여 화면이 길었다 — 2026-11-13)
  const { setNodeRef, isOver } = useDroppable({ id });
  const dragging = useDndContext().active !== null;
  return (
    <ul
      ref={setNodeRef}
      className={cn(
        'flex flex-col rounded-btn',
        (!empty || dragging) && 'min-h-11',
        isOver && 'bg-primary-weak',
      )}
    >
      {children}
      {empty && dragging && (
        <li className="px-3 py-2 text-caption text-fg-muted">{t('edit.dropHere')}</li>
      )}
    </ul>
  );
}

function Row({
  item,
  onToggle,
  onRemove,
  readOnly,
}: {
  item: DraftItem;
  onToggle: () => void;
  onRemove: () => void;
  readOnly: boolean;
}) {
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.key });
  return (
    <li
      ref={setNodeRef}
      data-check-key={item.key}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-center bg-surface',
        isDragging && 'relative z-10 rounded-btn shadow-lg',
      )}
    >
      {readOnly ? (
        <span className="w-3 shrink-0" />
      ) : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={t('checklist.dragHandle', { text: item.text })}
          className="grid size-11 shrink-0 cursor-grab touch-none place-items-center text-fg-muted active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        aria-disabled={readOnly || undefined}
        onClick={() => {
          if (readOnly) return;
          haptic();
          onToggle();
        }}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-btn pr-2 text-left active:bg-bg-subtle"
      >
        <span
          aria-hidden="true"
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-chip border-2',
            item.checked ? 'border-success bg-success text-white' : 'border-line',
          )}
        >
          {item.checked && <Check className="size-4" />}
        </span>
        <span
          className={cn(
            'min-w-0 break-words text-body-2',
            item.checked && 'text-fg-muted line-through',
          )}
        >
          {item.text}
        </span>
      </button>
      {!readOnly && (
        <button
          type="button"
          aria-label={t('checklist.delete', { text: item.text })}
          onClick={onRemove}
          className="grid size-11 shrink-0 place-items-center text-fg-muted"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </li>
  );
}
