import type { ItineraryItem, LocalDate } from '@trippocket/shared';
import {
  ArrowDownWideNarrow,
  ArrowUpDown,
  BedDouble,
  ClipboardCopy,
  ClipboardPaste,
  CopyPlus,
  MapPinned,
  Shuffle,
  Route,
} from 'lucide-react';
import { dayText } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../common/useTimeText';
import { copyText } from '../../shared/lib/clipboard';
import { openMapLink, type MapApp, type MapLink } from '../../shared/lib/directions';
import { BottomSheet, Chip, toast } from '../../shared/ui';
import { useState } from 'react';
import type { LegMode } from '@trippocket/shared';
import { useSettings } from '../../data/settingsStore';
import { legModesPatch } from '../../domain/legModes';
import { atomic } from '../../data/repositories/atomic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { LEG_MODE_ICON } from './legModes';
import { WishMenu } from './WishMenu';

/** 실험실 "이동 수단 한 번에" 고를 수 있는 수단 */
const DAY_MODES: readonly LegMode[] = ['walk', 'subway', 'bus', 'train', 'car', 'taxi', 'bike'];

/** 날짜 메뉴에서 넘어가는 시트 */
export type DayMenuNext =
  'dup-day' | 'swap-day' | 'lodging-stops' | 'bulk-add' | 'wish-spread' | 'wish-saved';

/**
 * 날짜 ⋯ 메뉴 (PlanPage에서 뺌, docs/35 A3): 글로 복사·하루 동선·복제·숙소 일정·붙여 넣기·시간순·동선 짧게
 */
export function DayMenuSheet({
  open,
  onOpenChange,
  items,
  date,
  dayLabel,
  canEdit,
  hasLodging,
  route,
  onSwitch,
  onSort,
  onShorten,
  wish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 보이는 일정 전부 */
  items: ItineraryItem[];
  /** 메뉴를 연 날 (가고 싶은 곳이면 null) */
  date: LocalDate | null;
  /** "1일차 · 10.24 (토)" 또는 "가고 싶은 곳" */
  dayLabel: string;
  canEdit: boolean;
  hasLodging: boolean;
  /** 하루 동선: 열 지도 링크와 지도 이름 (장소가 두 곳 이상일 때) */
  route: { link: MapLink; app: MapApp } | null;
  onSwitch: (next: DayMenuNext) => void;
  onSort: () => void;
  onShorten: () => void;
  /** 가고 싶은 곳 메뉴 (2026-12-17 사용자 요청): 여행 나라(저장 탭 칸)·지도에서 모두 보기 */
  wish?: { country: string | undefined; onMap: () => void } | undefined;
}) {
  const { t } = useTranslation();
  const { time: timeText } = useTimeText();
  // 여러 일정 붙여 넣기 (설정 "일정")
  const dayItems = items.filter((i) => i.date === date);
  // 설정 "이동 수단 한 번에" (2026-12-14 정식): 그날 첫 일정 다음부터 메모 빼고 같은 수단으로
  const dayLegOn = useSettings((st) => st.dayLegMode) && canEdit && !!date;
  const legTargets = dayItems.slice(1).filter((i) => i.kind !== 'note');
  const [legOpen, setLegOpen] = useState(false);
  // 실험실 "다른 날과 바꾸기" (2026-12-22)
  const swapOn = canEdit && !!date;
  // 가고 싶은 곳은 날짜 메뉴와 다른 4가지 (2026-12-17 사용자 요청)
  if (date === null && wish)
    return (
      <WishMenu
        open={open}
        onOpenChange={onOpenChange}
        title={t('plan.dayMenu', { day: dayLabel })}
        items={dayItems}
        canEdit={canEdit}
        country={wish.country}
        onMap={wish.onMap}
        onSwitch={onSwitch}
      />
    );
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('plan.dayMenu', { day: dayLabel })}
    >
      {/* 그날 일정을 카톡 등에 붙여 넣을 글로 */}
      {
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            void copyText(dayText(dayLabel, dayItems, timeText), t('labs.dayCopied'));
          }}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <ClipboardCopy aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('labs.copyDay')}</span>
            <span className="text-caption text-fg-muted">{t('labs.copyDayDesc')}</span>
          </span>
        </button>
      }
      {/* 그날 장소를 순서대로 길찾기로 (해외 Google, 국내 네이버·카카오 — 키 없는 공식 주소, 항공 구간 빼고) */}
      {route && (
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            openMapLink(route.link);
          }}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <MapPinned aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('labs.dayRoute')}</span>
            <span className="text-caption text-fg-muted">
              {t('labs.dayRouteDesc', { app: t(`dir.${route.app}`) })}
            </span>
          </span>
        </button>
      )}
      {/* 실험실: 그날 일정을 다른 날·다른 여행으로 복제 */}
      {canEdit && dayItems.length > 0 && (
        <button
          type="button"
          onClick={() => onSwitch('dup-day')}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <CopyPlus aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('duplicate.title')}</span>
            <span className="text-caption text-fg-muted">{t('duplicate.desc')}</span>
          </span>
        </button>
      )}
      {swapOn && (
        <button
          type="button"
          onClick={() => onSwitch('swap-day')}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <ArrowUpDown aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('swapDays.title')}</span>
            <span className="text-caption text-fg-muted">{t('swapDays.desc')}</span>
          </span>
        </button>
      )}
      {canEdit && hasLodging && (
        <button
          type="button"
          onClick={() => onSwitch('lodging-stops')}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <BedDouble aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('lodgingStop.title')}</span>
            <span className="text-caption text-fg-muted">{t('lodgingStop.menuDesc')}</span>
          </span>
        </button>
      )}
      {canEdit && date && (
        <button
          type="button"
          onClick={() => onSwitch('bulk-add')}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <ClipboardPaste aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('tool.bulkTitle')}</span>
            <span className="text-caption text-fg-muted">{t('tool.bulkMenuDesc')}</span>
          </span>
        </button>
      )}
      {dayLegOn && legTargets.length > 0 && (
        <div className="flex flex-col gap-2 py-3">
          <button
            type="button"
            aria-expanded={legOpen}
            onClick={() => setLegOpen((v) => !v)}
            className="flex w-full items-start gap-3 rounded-btn text-left"
          >
            <Shuffle aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
            <span className="flex flex-col">
              <span className="text-body-1">{t('idea.dayLegTitle')}</span>
              <span className="text-caption text-fg-muted">{t('idea.dayLegDesc')}</span>
            </span>
          </button>
          {legOpen && (
            <div className="flex flex-wrap gap-2 pl-8">
              {DAY_MODES.map((m) => {
                const Icon = LEG_MODE_ICON[m];
                return (
                  <Chip
                    key={m}
                    leading={<Icon aria-hidden="true" className="size-4" />}
                    onClick={() => {
                      onOpenChange(false);
                      void atomic(async () => {
                        for (const i of legTargets) await itemRepo.update(i.id, legModesPatch([m]));
                      }).then(() => toast(t('idea.dayLegDone', { n: legTargets.length })));
                    }}
                  >
                    {t(`legMode.${m}`)}
                  </Chip>
                );
              })}
            </div>
          )}
        </div>
      )}
      {canEdit && (
        <>
          <button
            type="button"
            onClick={() => onSort()}
            className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
          >
            <ArrowDownWideNarrow aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
            <span className="flex flex-col">
              <span className="text-body-1">{t('plan.sortByTime')}</span>
              <span className="text-caption text-fg-muted">{t('plan.sortByTimeDesc')}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onShorten()}
            className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
          >
            <Route aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
            <span className="flex flex-col">
              <span className="text-body-1">{t('plan.shortenRoute')}</span>
              <span className="text-caption text-fg-muted">{t('plan.shortenRouteDesc')}</span>
            </span>
          </button>
        </>
      )}
    </BottomSheet>
  );
}
