import type { ItineraryItem, LocalDate, Trip } from '@trippocket/shared';
import {
  ArrowDownWideNarrow,
  BedDouble,
  CalendarPlus,
  ClipboardCopy,
  ClipboardPaste,
  Clock4,
  CopyPlus,
  MapPinned,
  Route,
} from 'lucide-react';
import { useLab } from '../../data/labsStore';
import { dayText } from '../../domain/dayTools';
import { icsText } from '../../domain/labTools';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../../shared/hooks/useTimeText';
import { copyText } from '../../shared/lib/clipboard';
import { BottomSheet } from '../../shared/ui';
import { saveFile } from '../backup/backupUtils';
import { useSettings } from '../../data/settingsStore';

/** 날짜 메뉴에서 넘어가는 시트 */
export type DayMenuNext = 'dup-day' | 'lodging-stops' | 'bulk-add' | 'shift-day';

/**
 * 날짜 ⋯ 메뉴 (PlanPage에서 뺌, docs/35 A3): 글로 복사·하루 동선·복제·숙소 일정·붙여 넣기·시간 밀기·캘린더·시간순·동선 짧게
 */
export function DayMenuSheet({
  open,
  onOpenChange,
  trip,
  items,
  date,
  dayLabel,
  canEdit,
  hasLodging,
  routeUrl,
  onSwitch,
  onSort,
  onShorten,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  /** 보이는 일정 전부 (캘린더로 내보내기) */
  items: ItineraryItem[];
  /** 메뉴를 연 날 (가고 싶은 곳이면 null) */
  date: LocalDate | null;
  /** "1일차 · 10.24 (토)" 또는 "가고 싶은 곳" */
  dayLabel: string;
  canEdit: boolean;
  hasLodging: boolean;
  /** 하루 동선 Google 지도 주소 (장소가 두 곳 이상일 때) */
  routeUrl: string | null;
  onSwitch: (next: DayMenuNext) => void;
  onSort: () => void;
  onShorten: () => void;
}) {
  const { t } = useTranslation();
  const { time: timeText } = useTimeText();
  // 실험실 (2026-11-13 3차): 여러 일정 붙여 넣기 · 남은 일정 미루기 · 캘린더로 내보내기
  const bulkOn = useSettings((st) => st.bulkAdd);
  const shiftOn = useLab('shiftDay');
  const icsOn = useLab('calendarExport');
  const dayItems = items.filter((i) => i.date === date);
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
      {/* 그날 장소를 순서대로 Google 지도 길찾기로 (키 없는 공식 URL, 항공 구간 빼고) */}
      {routeUrl && (
        <a
          href={routeUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => onOpenChange(false)}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <MapPinned aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('labs.dayRoute')}</span>
            <span className="text-caption text-fg-muted">{t('labs.dayRouteDesc')}</span>
          </span>
        </a>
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
      {bulkOn && canEdit && date && (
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
      {shiftOn && canEdit && dayItems.some((i) => i.startTime) && (
        <button
          type="button"
          onClick={() => onSwitch('shift-day')}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <Clock4 aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('tool.shiftTitle')}</span>
            <span className="text-caption text-fg-muted">{t('tool.shiftMenuDesc')}</span>
          </span>
        </button>
      )}
      {icsOn && items.some((i) => i.date && i.kind !== 'note') && (
        <button
          type="button"
          onClick={() => {
            onOpenChange(false);
            void saveFile(
              `${trip.title}.ics`,
              icsText(trip, items, new Date()),
              trip.title,
              'text/calendar',
            );
          }}
          className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
        >
          <CalendarPlus aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
          <span className="flex flex-col">
            <span className="text-body-1">{t('tool.icsTitle')}</span>
            <span className="text-caption text-fg-muted">{t('tool.icsDesc')}</span>
          </span>
        </button>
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
