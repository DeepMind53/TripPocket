import { reveal } from '../../shared/lib/reveal';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import type { ChecklistTemplate } from '@trippocket/shared';
import { useChecklist, useSharedPacking, useTrip } from '../../data/hooks';
import { useEssentials } from '../essentials/useEssentials';
import {
  Check,
  IdCard,
  ListChecks,
  ListPlus,
  Plus,
  Share2,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useBeforeUnload, useBlocker, useParams } from 'react-router';
import { useMemberCount } from '../../data/tripRoles';
import type { PrepList as ListKind } from '../../data/repositories/checklistRepo';
import { useTranslation } from '../../i18n';
import { useBottomInset } from '../../shared/hooks/useBottomInset';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import {
  BottomSheet,
  Button,
  Chip,
  IconButton,
  SegmentedControl,
  toast,
  Skeleton,
  ScrollRow,
  confirmDelete,
} from '../../shared/ui';
import { ChecklistBoard } from './ChecklistBoard';
import { TemplateSheet } from './TemplateSheet';
import { PackCheckSheet } from './PackCheckSheet';
import { useChecklistDraft, type Draft, type DraftItem } from './useChecklistDraft';
import { WeatherPackingTips } from './WeatherPackingTips';
import { SharePackingSheet } from './SharePackingSheet';
import { SharedPacking } from './SharedPacking';
import { AssigneeSheet } from './AssigneeSheet';
import { useSettings } from '../../data/settingsStore';
import { parseConcepts } from '../../domain/tripCover';
import { conceptPacking } from '../../domain/conceptPacking';
import { withNightQty } from '../../domain/nightQty';
import { useLab } from '../../data/labsStore';
import { diffDays } from '@trippocket/shared';

/**
 * S-18 준비: 준비물 / 할 일.
 * 바꾼 내용은 바로 저장되지 않고 하단 [저장]·[취소]로 확정한다 (사용자 요청 2026-10-22).
 */
export function ChecklistPage() {
  const { t } = useTranslation();
  const { tripId = '' } = useParams();
  const [list, setList] = useState<ListKind>('packing');
  const { draft, dirty, actions, save, cancel } = useChecklistDraft(tripId);
  // 준비 목록은 사람마다 따로라 보기 전용으로 받은 여행도 내 목록은 늘 고친다 (2026-10-27)
  // 일행과 공유: 함께 쓰는 사람이 있을 때만
  const members = useMemberCount(tripId);
  const savedPacking = useChecklist(tripId, 'packing') ?? [];
  const sharedFromOthers = useSharedPacking(tripId) ?? [];
  const [shareOpen, setShareOpen] = useRouteSheet('checklist-share');
  const [templateOpen, setTemplateOpen] = useRouteSheet('checklist-template');
  const [saving, setSaving] = useState(false);
  const unpacked = draft?.packing.filter((i) => !i.checked) ?? [];
  const [checkItems, setCheckItems] = useState<DraftItem[] | null>(null);
  // "준비물 담당" (2026-12-14 실험실 → 2026-12-22 설정 "여행 준비"): 저장한 준비물에만 (저장 전 바뀐 내용이 있으면 숨김)
  const assignOn = useSettings((s) => s.packAssignee);
  const [assignOpen, setAssignOpen] = useRouteSheet('checklist-assign');
  // 해외 여행이면 맨 위에 나라별 필수 항목 바로가기 (docs/19)
  const trip = useTrip(tripId) ?? undefined;
  const essentials = useEssentials(trip);
  // "컨셉 맞춤 준비물" (2026-12-14 실험실 → 2026-12-22 설정 "여행 준비"): 여행 표지 컨셉이 있으면 후보를 한 번에 (저장 전 초안에)
  const conceptOn = useSettings((s) => s.conceptPacking);
  // 컨셉 여러 개 (2026-12-15): 한 버튼으로 모두, 겹치는 준비물은 한 번
  const concepts = conceptOn ? parseConcepts(trip?.cover.mark) : [];
  // 실험실 "박 수 맞춤 수량" (2026-12-24 5차): 템플릿의 속옷·양말 등에 ×N (날짜 미정 여행은 빼고)
  const nightQtyOn = useLab('nightQty');

  // 저장하지 않고 다른 화면으로 가려 하면 묻는다 (같은 화면의 시트 열기는 제외)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((e) => {
    if (dirty) e.preventDefault();
  });

  if (!draft) return <Skeleton rows={2} />;
  const items = draft[list];
  const done = items.filter((i) => i.checked).length;
  const total = items.length;

  async function doSave() {
    setSaving(true);
    try {
      await save();
      toast(t('checklist.saved'));
    } catch {
      toast(t('form.failed'));
    } finally {
      setSaving(false);
    }
  }

  function applyTemplate(tpl: ChecklistTemplate) {
    const nights = trip && !trip.undated ? diffDays(trip.startDate, trip.endDate) : 0;
    const entries =
      nightQtyOn && list === 'packing' && draft
        ? withNightQty(
            tpl.items,
            nights,
            draft.packing.map((i) => i.text),
          )
        : tpl.items;
    const added = actions.applyTemplate(list, entries);
    setTemplateOpen(false);
    toast(added > 0 ? t('checklist.templateAdded', { n: added }) : t('checklist.templateNoNew'));
  }

  return (
    <div className={`flex flex-col gap-4 px-5 pt-3 ${dirty ? 'pb-24' : 'pb-20'}`}>
      {essentials && essentials.total > 0 && (
        <Link
          to={`/trips/${tripId}/essentials`}
          // 점선은 빈 자리·절취선 뜻이라 바로가기는 다른 줄처럼 실선 카드 (docs/31 U3)
          className="tabular flex items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-3 text-body-2 font-semibold"
        >
          <span>
            <InlineIcon icon={IdCard} />
            {t('essentials.title')}
          </span>
          <span className="text-primary">
            {essentials.done}/{essentials.total} ›
          </span>
        </Link>
      )}
      {/* 템플릿에서 불러오기 */}
      <Button
        variant="secondary"
        fullWidth
        leading={<ListPlus aria-hidden="true" className="size-4" />}
        onClick={() => setTemplateOpen(true)}
      >
        {t('checklist.template')}
      </Button>

      <SegmentedControl
        label={t('checklist.listLabel')}
        value={list}
        onChange={setList}
        options={[
          { value: 'packing', label: t('checklist.packing') },
          { value: 'todo', label: t('checklist.todo') },
        ]}
      />

      {total > 0 && <Progress done={done} total={total} list={list} />}

      <AddRow key={list} list={list} draft={draft} actions={actions} />

      {/* 날씨 맞춤 준비물 (2026-10-27 실험실에서 정식) */}
      {list === 'packing' && trip && (
        <WeatherPackingTips
          trip={trip}
          have={draft.packing.map((i) => i.text)}
          onAdd={(tip) => {
            actions.add('packing', { text: tip.text, category: tip.category });
            toast(t('labs.packAdded', { text: tip.text }));
          }}
        />
      )}

      {/* 일행과 공유 (준비물만) */}
      {list === 'packing' && members > 1 && (
        <Button
          variant="secondary"
          fullWidth
          leading={<Share2 aria-hidden="true" className="size-4" />}
          onClick={() => setShareOpen(true)}
        >
          {savedPacking.some((i) => i.shared)
            ? t('checklist.share.buttonOn', { n: savedPacking.filter((i) => i.shared).length })
            : t('checklist.share.button')}
        </Button>
      )}
      {list === 'packing' && (
        <SharedPacking
          items={sharedFromOthers}
          have={draft.packing.map((i) => i.text)}
          onAdd={(i) => {
            actions.add('packing', { text: i.text, category: i.category });
            toast(t('labs.packAdded', { text: i.text }));
          }}
        />
      )}
      <SharePackingSheet
        open={shareOpen}
        onOpenChange={setShareOpen}
        tripId={tripId}
        items={savedPacking}
      />

      {total === 0 && list === 'todo' && (
        <p className="py-6 text-center text-body-2 text-fg-muted">{t('checklist.emptyTodo')}</p>
      )}

      {list === 'packing' && concepts.length > 0 && (
        <Button
          variant="secondary"
          className="self-start"
          leading={<Sparkles aria-hidden="true" className="size-4" />}
          onClick={() => {
            const added = actions.applyTemplate(
              'packing',
              [...new Set(concepts.flatMap((c) => conceptPacking(c)))].map((text) => ({ text })),
            );
            toast(added > 0 ? t('labPrep.conceptAdded', { n: added }) : t('labPrep.conceptNone'));
          }}
        >
          {t('labPrep.conceptButton', {
            concept: concepts.map((c) => t(`tripCover.c.${c}`)).join(', '),
          })}
        </Button>
      )}
      {/* 실험실 "준비물 마지막 확인" (docs/35 B15): 안 챙긴 준비물이 있으면 */}
      {list === 'packing' && unpacked.length > 0 && (
        <Button
          variant="secondary"
          className="self-start"
          leading={<ListChecks aria-hidden="true" className="size-4" />}
          onClick={() => setCheckItems(unpacked)}
        >
          {t('packCheck.button')}
        </Button>
      )}
      {list === 'packing' && !dirty && savedPacking.length > 0 && assignOn && (
        <div className="flex flex-wrap gap-2">
          {assignOn && (
            <Button
              variant="secondary"
              leading={<UserRound aria-hidden="true" className="size-4" />}
              onClick={() => setAssignOpen(true)}
            >
              {t('labx.assignButton')}
            </Button>
          )}
        </div>
      )}
      {assignOn && assignOpen && (
        <AssigneeSheet
          open
          onOpenChange={setAssignOpen}
          tripId={tripId}
          items={savedPacking}
          shared={members > 1}
        />
      )}
      {checkItems && (
        <PackCheckSheet
          open
          onOpenChange={(o) => {
            if (o) return;
            setCheckItems(null);
            // 확인한 것을 바로 저장 (저장 막대를 다시 누르지 않게)
            if (dirty) void doSave();
          }}
          items={checkItems}
          onPacked={(key) => actions.toggle('packing', key)}
          onSkip={(key) => actions.remove('packing', key)}
        />
      )}
      <ChecklistBoard
        items={items}
        categories={list === 'packing' ? draft.categories : undefined}
        onToggle={(key) => actions.toggle(list, key)}
        onRemove={(key) => {
          const name = items.find((i) => i.key === key)?.text ?? '';
          void confirmDelete(t('confirm.checklist', { name })).then(
            (ok) => ok && actions.remove(list, key),
          );
        }}
        onRemoveGroup={(name) =>
          void confirmDelete(t('confirm.group', { name })).then((ok) => {
            if (!ok) return;
            actions.removeCategory(name);
            toast(t('checklist.groupDeleted', { name }));
          })
        }
        onReorder={(next) => actions.reorder(list, next)}
      />

      {dirty && <SaveBar saving={saving} onSave={() => void doSave()} onCancel={cancel} />}

      <TemplateSheet
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        list={list}
        current={items.map((i) => ({ text: i.text, category: i.category }))}
        onApply={applyTemplate}
        tripId={tripId}
        onApplyEntries={(entries) => applyTemplate({ items: entries } as ChecklistTemplate)}
      />

      <BottomSheet
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => {
          if (!o && blocker.state === 'blocked') blocker.reset();
        }}
        title={t('checklist.unsavedTitle')}
        description={t('checklist.unsavedDesc')}
      >
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            fullWidth
            onClick={() =>
              void save().then(
                () => {
                  if (blocker.state === 'blocked') blocker.proceed();
                },
                // 저장 실패면 떠나지 않고 그대로 — 바꾼 내용을 잃지 않게
                () => toast(t('form.failed')),
              )
            }
          >
            {t('checklist.saveAndLeave')}
          </Button>
          <Button
            variant="dangerSoft"
            fullWidth
            onClick={() => {
              cancel();
              if (blocker.state === 'blocked') blocker.proceed();
            }}
          >
            {t('checklist.leaveWithoutSave')}
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => blocker.state === 'blocked' && blocker.reset()}
          >
            {t('checklist.keepEditing')}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}

function Progress({ done, total, list }: { done: number; total: number; list: ListKind }) {
  const { t } = useTranslation();
  return (
    // 출발 게이트 모양 (docs/29 §4.6) — 문구는 그대로 (사용자 결정 2026-11-10)
    <div className="flex flex-col gap-2 rounded-card bg-bg-subtle px-4 py-3" aria-live="polite">
      <div className="flex items-baseline justify-between gap-2 text-body-1 font-semibold">
        <span>
          {done === total
            ? t('checklist.allDone')
            : t(list === 'packing' ? 'checklist.progress' : 'checklist.progressTodo', {
                done,
                total,
              })}
        </span>
        <span className="tabular text-caption font-medium text-fg-muted">
          {Math.round((done / total) * 100)}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label={t('checklist.progress', { done, total })}
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full origin-left rounded-full bg-success transition-transform duration-300 ease-soft motion-reduce:transition-none"
          style={{ transform: `scaleX(${done / total})` }}
        />
      </div>
    </div>
  );
}

function AddRow({
  list,
  draft,
  actions,
}: {
  list: ListKind;
  draft: Draft;
  actions: ReturnType<typeof useChecklistDraft>['actions'];
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [category, setCategory] = useState<string>(draft.categories[0] ?? '기타');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const categoryForm = useRef<HTMLFormElement>(null);
  // 칩이 많으면 입력칸·체크 버튼이 칩 줄 오른쪽 밖에 생긴다 → 끝까지 보이게 민다 (사용자 요청 2026-11-02)
  useEffect(() => {
    if (addingCategory) categoryForm.current?.scrollIntoView?.({ block: 'nearest', inline: 'end' });
  }, [addingCategory]);
  // 고른 카테고리를 그룹 삭제로 지웠으면 첫 카테고리로
  const selectedCategory = draft.categories.includes(category)
    ? category
    : (draft.categories[0] ?? '기타');

  function add() {
    if (!text.trim()) {
      toast(t('checklist.needText'));
      return;
    }
    const key = actions.add(list, {
      text,
      ...(list === 'packing' ? { category: selectedCategory } : {}),
    });
    setText('');
    // 방금 넣은 항목이 화면 밖이면 보이게 — 입력칸은 그대로 보이게 둔다 (2026-12-03)
    window.requestAnimationFrame(() => {
      const row = document.querySelector(`[data-check-key="${key}"]`);
      const input = document.getElementById('checklist-new');
      if (row && input) reveal(input, [row]);
    });
  }

  function addCategory() {
    const name = newCategory.trim();
    if (!name) return;
    if (!actions.addCategory(name)) {
      toast(t('checklist.categoryExists'));
      return;
    }
    setCategory(name);
    setNewCategory('');
    setAddingCategory(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          id="checklist-new"
          aria-label={
            list === 'packing' ? t('checklist.addPlaceholder') : t('checklist.addTodoPlaceholder')
          }
          placeholder={
            list === 'packing' ? t('checklist.addPlaceholder') : t('checklist.addTodoPlaceholder')
          }
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary"
        />
        <Button type="submit" leading={<Plus aria-hidden="true" className="size-4" />}>
          {t('checklist.add')}
        </Button>
      </form>
      {list === 'packing' && (
        <ScrollRow
          role="radiogroup"
          aria-label={t('checklist.category')}
          className="flex items-center gap-1.5 pt-1.5 pb-1"
        >
          {draft.categories.map((c) => (
            <Chip
              key={c}
              role="radio"
              aria-checked={c === selectedCategory}
              selected={c === selectedCategory}
              onClick={() => setCategory(c)}
            >
              {c}
            </Chip>
          ))}
          {addingCategory ? (
            <form
              ref={categoryForm}
              className="flex shrink-0 items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                addCategory();
              }}
            >
              <input
                id="checklist-new-category"
                aria-label={t('checklist.categoryPlaceholder')}
                placeholder={t('checklist.categoryPlaceholder')}
                value={newCategory}
                maxLength={30}
                autoFocus
                onChange={(e) => setNewCategory(e.target.value)}
                className="h-[34px] w-28 rounded-full border border-primary bg-surface px-3 text-caption outline-none"
              />
              <IconButton
                type="submit"
                label={t('checklist.categoryAdd')}
                icon={<Check />}
                tone="tint"
              />
              <IconButton
                label={t('checklist.cancel')}
                icon={<X />}
                tone="cancel"
                onClick={() => setAddingCategory(false)}
              />
            </form>
          ) : (
            <Chip
              aria-label={t('checklist.categoryAdd')}
              onClick={() => setAddingCategory(true)}
              className="border-dashed"
            >
              <Plus aria-hidden="true" className="size-4" />
            </Chip>
          )}
        </ScrollRow>
      )}
    </div>
  );
}

/** 하단 플로팅 [취소] [저장] — 바꾼 내용이 있을 때만 (탭바 바로 위, 위치 고정) */
function SaveBar({
  saving,
  onSave,
  onCancel,
}: {
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  // 토스트가 저장 버튼 줄 위에 뜨도록
  useBottomInset(56 + 72);
  return (
    <div
      role="region"
      data-bottom-bar=""
      aria-label={t('checklist.unsavedBar')}
      // 탭 바 위 — 입력하는 동안은 탭 바가 숨으니 자판 바로 위로 (index.css tp-above-tabbar, 2026-12-03)
      className="tp-above-tabbar fixed inset-x-0 z-30 mx-auto flex w-full max-w-[560px] gap-2 px-4"
    >
      <Button
        variant="cancel"
        size="lg"
        className="flex-1 shadow-card"
        onClick={onCancel}
        disabled={saving}
      >
        {t('checklist.cancel')}
      </Button>
      <Button size="lg" className="flex-[2] shadow-card" loading={saving} onClick={onSave}>
        {t('checklist.save')}
      </Button>
    </div>
  );
}
