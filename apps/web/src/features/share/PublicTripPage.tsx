import { Link2 } from 'lucide-react';
import { getTripDays, type PublicTrip } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { unreachable } from '../../data/api/client';
import { shareApi } from '../../data/api/share';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../common/useTimeText';
import { OfflineRetry } from './OfflineRetry';
import { formatMonthDay, formatPeriod } from '../../shared/lib/dateFormat';
import { EmptyState, RouteLine, RouteStop, Spinner, TripMark, routeColor } from '../../shared/ui';

/**
 * S-40 보기 전용 공유 일정 — 로그인 없이, 기기에 저장하지 않고 화면에만 보여 준다
 */
export function PublicTripPage() {
  const { t } = useTranslation();
  const { shareId = '' } = useParams();
  // ?day=YYYY-MM-DD: 여행 모드 "오늘 일정 보내기"로 받은 링크는 그날만 (docs/27 E1)
  const [search] = useSearchParams();
  const onlyDay = search.get('day');
  const { time } = useTimeText();
  const [data, setData] = useState<PublicTrip | null | undefined>(undefined);
  // 기한이 지난 링크 (서버 410, docs/35 B11)
  const [expired, setExpired] = useState(false);
  // 서버에 닿지 못함 — "꺼진 링크"가 아니다. 다시 시도할 때마다 +1
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void shareApi.view(shareId).then((r) => {
      if (!alive) return;
      setOffline(unreachable(r));
      setExpired(!r.ok && r.status === 410);
      setData(r.ok ? r.data : null);
    });
    return () => {
      alive = false;
    };
  }, [shareId, attempt]);

  if (data === undefined)
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    );
  if (data === null && offline)
    return (
      <OfflineRetry
        onRetry={() => {
          setData(undefined);
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (data === null)
    return (
      <EmptyState
        asPageTitle
        icon={Link2}
        title={expired ? t('share.expiredTitle') : t('share.publicGone')}
        description={expired ? t('share.expiredDesc') : t('share.publicGoneDesc')}
        action={
          <Link to="/" className="font-semibold text-primary">
            {t('share.openApp')}
          </Link>
        }
      />
    );

  const { trip, items, bookings } = data;
  const allDays = getTripDays(trip.startDate, trip.endDate);
  const days = onlyDay && allDays.includes(onlyDay) ? [onlyDay] : allDays;
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <header className="bg-primary px-5 pt-8 pb-6 text-on-primary">
        <p className="text-caption opacity-80">{t('share.publicBadge')}</p>
        <h1 className="text-title-1">
          <TripMark cover={trip.cover} variant="inline" fallback="" /> {trip.title}
        </h1>
        <p className="tabular text-body-2 opacity-90">
          {formatPeriod(trip.startDate, trip.endDate)}
        </p>
      </header>
      <div className="flex flex-col gap-4 px-5 pt-4">
        {days.map((date) => {
          // 그날만 볼 때도 일차·색은 여행 전체 기준
          const i = allDays.indexOf(date);
          const day = items
            .filter((it) => it.date === date)
            .sort((a, b) => (a.order < b.order ? -1 : 1));
          const bk = bookings.filter((b) => b.start.date === date);
          if (day.length === 0 && bk.length === 0) return null;
          return (
            // 일정 화면과 같은 노선 모양 (docs/29 §7.22) — 읽기 전용, 정보는 그대로
            <section key={date} className="flex flex-col">
              <h2 className="tabular flex items-center gap-2 border-b border-line pb-2 text-body-1 font-semibold">
                <span
                  className="rounded-full px-2.5 py-0.5 text-caption font-semibold text-on-primary"
                  style={{ background: routeColor(i).ink }}
                >
                  {t('plan.dayN', { n: i + 1 })}
                </span>
                {formatMonthDay(date)}
              </h2>
              {bk.length > 0 && (
                <ul className="flex flex-col divide-y divide-line pt-1">
                  {bk.map((b) => (
                    <li key={b.id} className="flex gap-3 py-3 text-body-2">
                      <span className="tabular w-16 shrink-0 text-caption text-fg-sub">
                        {time(b.start.time) ?? ''}
                      </span>
                      <span className="flex-1">
                        {b.title}{' '}
                        <span className="text-caption text-fg-muted">
                          · {t(`bookingKind.${b.kind}`)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {day.length > 0 && (
                <RouteLine
                  label={`${t('plan.dayN', { n: i + 1 })} · ${formatMonthDay(date)}`}
                  dayIndex={i}
                  className="pt-3"
                >
                  {day.map((it, n) => (
                    <RouteStop
                      key={it.id}
                      number={it.kind === 'note' ? undefined : n + 1}
                      title={it.title}
                      meta={it.place?.address}
                      time={time(it.startTime) ?? undefined}
                      last={n === day.length - 1}
                    />
                  ))}
                </RouteLine>
              )}
            </section>
          );
        })}
        <Link to="/" className="mt-2 text-center text-caption font-medium text-primary">
          {t('share.madeWith')}
        </Link>
      </div>
    </div>
  );
}
