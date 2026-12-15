import type { ItineraryItem } from '@trippocket/shared';
import { Route, X } from 'lucide-react';
import { useState } from 'react';
import { useSettings } from '../../data/settingsStore';
import { shorterOrder } from '../../domain/tripHints';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';

const KEY = 'tp-shorter-closed';
/** 닫은 일정 모양(장소 순서·좌표)의 짧은 지문 — 이 기기에만, 최근 50개 */
const closedList = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
function fingerprint(stops: readonly { id: string; coords: { lat: number; lng: number } }[]) {
  const text = stops
    .map((x) => `${x.id}@${x.coords.lat.toFixed(4)},${x.coords.lng.toFixed(4)}`)
    .join('|');
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * 더 짧은 순서 (설정 "일정·알림", 2026-11-13 실험실에서 정식): 하루 장소 순서를 바꾸면 직선 합이 줄 때
 * 그 순서를 알려만 준다 (바꾸지 않음). 메모·예약에서 넘어온 일정은 빼고 좌표가 있는 장소만.
 * 닫으면 그 일정 모양에서는 다시 안 보이고, 장소·순서가 바뀌면 다시 보인다 (2026-12-15 사용자 요청)
 */
export function ShorterOrderHint({ items }: { items: readonly ItineraryItem[] }) {
  const { t } = useTranslation();
  const on = useSettings((s) => s.shorterOrder);
  const [closed, setClosed] = useState(closedList);
  if (!on) return null;
  const stops = items
    .filter((i) => i.kind !== 'note' && !i.bookingId && i.place?.coords)
    .map((i) => ({
      id: i.id,
      title: i.title,
      coords: i.place!.coords!,
      fixed: i.kind === 'lodging',
    }));
  const order = shorterOrder(stops);
  if (!order) return null;
  const mark = fingerprint(stops);
  if (closed.includes(mark)) return null;
  const close = () => {
    const next = [...closed.filter((x) => x !== mark), mark].slice(-50);
    localStorage.setItem(KEY, JSON.stringify(next));
    setClosed(next);
  };
  return (
    <div className="mb-2 flex items-start gap-1 rounded-btn bg-primary-weak py-2 pr-1 pl-3 text-caption text-primary">
      <p className="min-w-0 flex-1 whitespace-pre-line">
        <InlineIcon icon={Route} />
        {t('hint.shorter', { km: order.saveKm, order: order.titles.join(' → ') })}
      </p>
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={close}
        className="-my-3 grid size-12 shrink-0 place-items-center rounded-full active:bg-primary/10"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
