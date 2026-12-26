import { dayNumberOf, getTripStatus, todayIn, type Trip } from '@trippocket/shared';
import { BookOpen, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { formatPeriod } from '../../shared/lib/dateFormat';
import { EmptyState, TripMark } from '../../shared/ui';
import { PastTripPanel } from './PastTripPanel';

/** 처음 보이는 여행 수 — 나머지는 [더 보기] */
const SHOWN = 5;

/**
 * 기록 탭 "다녀온 여행" (2026-12-23 사용자 요청): 최근 여행 먼저, 카드를 누르면 그 아래에 그 여행의 기록이
 * 펼쳐진다 (한 번에 하나). ?open=<여행 id>로 들어오면 그 여행을 펼친 채로 (회고 카드에서)
 */
export function PastTrips({ pastTrips, loaded }: { pastTrips: readonly Trip[]; loaded: boolean }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const want = params.get('open');
  const recent = [...pastTrips].sort((a, b) =>
    a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0,
  );
  const [open, setOpen] = useState<string | null>(want);
  const [all, setAll] = useState(() => {
    const at = recent.findIndex((tr) => tr.id === want);
    return at >= SHOWN;
  });
  const openRef = useRef<HTMLLIElement>(null);
  // 회고 카드에서 왔으면 그 카드로 스크롤 (처음 한 번)
  useEffect(() => {
    if (want) openRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [want, loaded]);

  const shown = all ? recent : recent.slice(0, SHOWN);
  const dayNow = new Map<string, number>();
  for (const tr of shown) {
    const n = ongoingDay(tr);
    if (n !== null) dayNow.set(tr.id, n);
  }
  return (
    <section
      id="past-trips"
      aria-label={t('records.pastTitle')}
      className="flex scroll-mt-20 flex-col gap-2"
    >
      <h2 className="text-body-1 font-semibold">{t('records.pastTitle')}</h2>
      {loaded && recent.length === 0 && (
        <EmptyState
          icon={BookOpen}
          title={t('records.empty')}
          description={t('records.emptyDesc')}
        />
      )}
      <ul className="flex flex-col gap-2">
        {shown.map((tr) => {
          const isOpen = open === tr.id;
          return (
            <li
              key={tr.id}
              ref={tr.id === want ? openRef : undefined}
              className="scroll-mt-20 overflow-hidden rounded-card border border-line bg-surface shadow-card"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : tr.id)}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-btn text-[24px]"
                  style={{
                    background: `${tr.cover.color ?? '#2F6BFF'}22`,
                    color: tr.cover.color ?? '#2F6BFF',
                  }}
                >
                  <TripMark cover={tr.cover} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-body-1 font-semibold">{tr.title}</span>
                  <span className="tabular text-caption text-fg-muted">
                    {formatPeriod(tr.startDate, tr.endDate)}
                    {/* 여행 중이면 몇 일차인지 — 기록은 지금까지 것만 */}
                    {dayNow.get(tr.id) !== undefined && (
                      <span className="text-primary">
                        {' · '}
                        {t('date.ongoing', { n: dayNow.get(tr.id) ?? 1 })}
                      </span>
                    )}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    'size-5 shrink-0 text-fg-muted transition-transform',
                    isOpen && 'rotate-180',
                  )}
                />
              </button>
              {isOpen && <PastTripPanel trip={tr} />}
            </li>
          );
        })}
      </ul>
      {!all && recent.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="h-11 rounded-btn border border-line text-body-2 font-medium text-fg-sub"
        >
          {t('pastTrip.more', { n: recent.length - SHOWN })}
        </button>
      )}
    </section>
  );
}

/** 여행 중이면 오늘이 몇 일차인지, 아니면 null */
function ongoingDay(tr: Trip): number | null {
  const today = todayIn(tr.timezone);
  if (getTripStatus(tr.startDate, tr.endDate, today) !== 'ongoing') return null;
  return dayNumberOf(tr.startDate, tr.endDate, today) ?? null;
}
