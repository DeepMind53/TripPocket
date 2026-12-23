import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import { useState } from 'react';
import type { PhotoGroupTrip } from '../../domain/photoGroups';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';
import { entryOf, type PhotoEntry } from '../photos/photoEntry';
import { PhotoThumb } from '../photos/PhotoThumb';

export type AlbumPhoto = {
  id: string;
  tripId: string;
  itemId: string;
  createdAt: string;
  entry: PhotoEntry;
};

/**
 * 사진 모아보기 "여행별" (2026-12-23 사용자 요청): 여행 → 일차 → 일정 이름 아래 사진.
 * 여행 머리에 [모두 받기]와 공유 사진 보관 마감, 고르기 중이면 일차마다 [그날 전부]
 */
export function PhotoAlbumTrips({
  groups,
  thumbs,
  keepUntil,
  selecting,
  selected,
  onOpen,
  onHold,
  onPickMany,
  onSaveAll,
}: {
  groups: readonly PhotoGroupTrip<AlbumPhoto>[];
  thumbs: ReadonlyMap<string, string>;
  /** 여행 id → 공유 사진 보관 마감일 (공유 사진이 있을 때만) */
  keepUntil: ReadonlyMap<string, string>;
  selecting: boolean;
  selected: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onHold: (id: string) => void;
  onPickMany: (ids: string[]) => void;
  onSaveAll: (tripId: string) => void;
}) {
  const { t } = useTranslation();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => {
        const shut = closed.has(g.trip.id);
        const until = keepUntil.get(g.trip.id);
        const Chevron = shut ? ChevronDown : ChevronUp;
        return (
          <section key={g.trip.id} aria-label={g.trip.title} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-expanded={!shut}
                onClick={() =>
                  setClosed((s) => {
                    const n = new Set(s);
                    if (n.has(g.trip.id)) n.delete(g.trip.id);
                    else n.add(g.trip.id);
                    return n;
                  })
                }
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="truncate text-body-1 font-semibold">{g.trip.title}</span>
                <span className="tabular shrink-0 text-caption text-fg-muted">
                  {t('album.count', { n: g.count })}
                </span>
                <Chevron aria-hidden="true" className="ml-auto size-4 shrink-0 text-fg-muted" />
              </button>
              {!selecting && (
                <button
                  type="button"
                  onClick={() => onSaveAll(g.trip.id)}
                  className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-line px-3 text-caption font-medium text-fg-sub"
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  {t('photoShare.saveAll')}
                </button>
              )}
            </div>
            {until && (
              <p className="tabular -mt-2 text-caption text-fg-muted">
                {t('photoShare.keepUntil', { date: formatMonthDay(until) })}
              </p>
            )}
            {!shut &&
              g.days.map((d) => {
                const k = d.key;
                const dayKey = k.kind === 'day' ? k.date : k.kind;
                const ids = d.items.flatMap((i) =>
                  i.photos.filter((p) => p.entry.kind === 'local').map((p) => p.id),
                );
                return (
                  <div key={dayKey} className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      {k.kind === 'day' && k.n > 0 ? (
                        <span
                          className="rounded-full px-2.5 py-0.5 text-caption font-semibold text-white"
                          style={{ background: DAY_LINE_HEX[(k.n - 1) % DAY_COLORS] }}
                        >
                          {t('photos.dayN', { n: k.n })}
                        </span>
                      ) : (
                        <span className="rounded-full bg-bg-subtle px-2.5 py-0.5 text-caption font-semibold text-fg-sub">
                          {k.kind === 'wish'
                            ? t('photos.wish')
                            : k.kind === 'orphan'
                              ? t('album.orphan')
                              : formatMonthDay(k.date)}
                        </span>
                      )}
                      {k.kind === 'day' && (
                        <span className="tabular text-caption text-fg-muted">
                          {formatMonthDay(k.date)}
                        </span>
                      )}
                      {selecting && ids.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPickMany(ids)}
                          className="ml-auto h-8 rounded-full border border-line px-3 text-caption font-medium text-fg-sub"
                        >
                          {t('photoShare.pickDay')}
                        </button>
                      )}
                    </div>
                    {d.items.map((it) => (
                      <div key={it.item?.id ?? 'none'} className="flex flex-col gap-1.5">
                        {it.item && (
                          <p className="flex items-baseline gap-1.5 text-caption text-fg-sub">
                            <span className="truncate font-semibold text-fg">{it.item.title}</span>
                            {it.item.startTime && (
                              <span className="tabular shrink-0">{it.item.startTime}</span>
                            )}
                          </p>
                        )}
                        <ul className="grid grid-cols-4 gap-1.5">
                          {it.photos.map((p, i) => (
                            <li key={p.id}>
                              <PhotoThumb
                                entry={p.entry}
                                thumb={thumbs.get(p.id)}
                                label={t('photos.openN', {
                                  kind: t(
                                    p.entry.kind === 'local' && p.entry.row.kind === 'receipt'
                                      ? 'photos.receipt'
                                      : 'photos.photo',
                                  ),
                                  n: i + 1,
                                })}
                                orphan={!it.item}
                                selecting={selecting}
                                selected={selected.has(entryOf.id(p.entry))}
                                onOpen={() => onOpen(p.id)}
                                onHold={() => onHold(p.id)}
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                );
              })}
          </section>
        );
      })}
    </div>
  );
}
