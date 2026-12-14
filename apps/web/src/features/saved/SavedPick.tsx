import type { SavedPlace } from '@trippocket/shared';
import { Heart } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSavedPlaces } from '../../data/hooks';
import { useTranslation } from '../../i18n';

/**
 * 일정 추가에서 "저장 장소"(2026-12-14 "저장한 장소에서 고르기"에서 줄임) (사용자 요청 2026-10-26): 그 여행 나라에 저장한 곳만.
 * 고르면 이름·종류·주소·좌표를 채운다 (저장 목록은 그대로 — 일정과 따로 관리)
 */
export function SavedPick({
  countries,
  onPick,
  beside,
  festival,
}: {
  /** 여행 목적지 나라 코드 */
  countries: readonly string[];
  onPick: (place: SavedPlace) => void;
  /** 버튼 옆에 붙일 것 — 일정 추가의 [이날 숙소] (2026-12-03) */
  beside?: ReactNode;
  /** 그 오른쪽 [축제·행사] (2026-12-14) */
  festival?: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const list = (useSavedPlaces() ?? []).filter(
    (p) => p.countryCode && countries.includes(p.countryCode),
  );
  if (countries.length === 0) {
    return beside || festival ? (
      <div className="flex flex-wrap items-center gap-2">
        {beside}
        {festival}
      </div>
    ) : null;
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* 0개면 눌러도 빈 목록이라 막고 저장하는 법을 한 줄로 (docs/31 C4). 하트는 글자색 (U10) */}
        <button
          type="button"
          aria-expanded={open}
          disabled={list.length === 0}
          onClick={() => setOpen(!open)}
          className="flex h-10 items-center gap-1.5 rounded-full border border-line px-3 text-caption font-medium text-fg-sub disabled:cursor-not-allowed disabled:text-fg-muted"
        >
          <Heart aria-hidden="true" className="size-4" />
          {t('saved.pick')} · {list.length}
        </button>
        {beside}
        {festival}
      </div>
      {list.length === 0 && (
        <p className="-mt-1 text-caption text-fg-muted">{t('saved.pickHow')}</p>
      )}
      {open && list.length > 0 && (
        <ul className="flex max-h-48 flex-col divide-y divide-line overflow-y-auto rounded-card border border-line">
          {list.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(p);
                  setOpen(false);
                }}
                className="flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left"
              >
                <span className="truncate text-body-2 font-medium">{p.name}</span>
                {p.address && (
                  <span className="truncate text-caption text-fg-muted">{p.address}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
