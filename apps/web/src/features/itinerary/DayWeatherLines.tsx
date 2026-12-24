import { CloudSun, Shirt } from 'lucide-react';
import { useEffect, useState } from 'react';
import { todayIn } from '@trippocket/shared';
import { useLab } from '../../data/labsStore';
import { pushSnap, shiftOf, snapOf, type SnapStore } from '../../domain/forecastShift';
import { outfitOf } from '../../domain/outfit';
import { useTranslation } from '../../i18n';
import type { TripDayWeather } from '../common/useTripWeather';

const PREFIX = 'tp-fc:';

function readSnap(key: string): SnapStore | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as SnapStore | null;
    return v && typeof v.at === 'string' && v.cur ? v : null;
  } catch {
    return null;
  }
}

/** 지난 날의 예보 기록은 지운다 (키 = tp-fc:시간대:날짜) */
function pruneSnaps(today: string) {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX) && (k.split(':').at(-1) ?? '') < today) localStorage.removeItem(k);
  }
}

/**
 * 일정 날짜 아래 날씨 한 줄 (실험실 5차 2026-12-24):
 * 오늘 옷차림(오늘·내일만) · 예보 바뀐 날(어제 본 예보와 크게 다르면, 이 기기에 하루 한 장 저장)
 */
export function DayWeatherLines({
  date,
  weather,
  timezone,
  near,
}: {
  date: string;
  /** 예보(작년 기록·지난 날 아님)만 넘긴다 */
  weather: TripDayWeather;
  timezone: string;
  /** 오늘·내일 — 옷차림은 이 날만 */
  near: boolean;
}) {
  const { t } = useTranslation();
  const outfitOn = useLab('outfitTip');
  const shiftOn = useLab('forecastShift');
  const key = `${PREFIX}${timezone}:${date}`;
  const [stored] = useState(() => (shiftOn ? readSnap(key) : null));
  const next = shiftOn ? pushSnap(stored, todayIn(), snapOf(weather)) : null;
  const shift = next?.prev ? shiftOf(next.prev, next.cur) : null;
  const json = next ? JSON.stringify(next) : '';
  useEffect(() => {
    if (!json) return;
    try {
      localStorage.setItem(key, json);
      pruneSnaps(todayIn());
    } catch {
      // 저장 못 해도 화면은 그대로
    }
  }, [key, json]);

  const outfit = outfitOn && near ? outfitOf(weather) : null;
  if (!outfit && !shift) return null;
  const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
  return (
    <>
      {outfit && (
        <p className="mx-4 mt-2 flex items-center gap-1.5 text-caption text-fg-sub">
          <Shirt aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span className="sr-only">{t('lab5.outfit.label')}</span>
          <span className="min-w-0 truncate">
            {[
              t(`lab5.outfit.top.${outfit.top}`),
              ...outfit.extras.map((e) => t(`lab5.outfit.extra.${e}`)),
            ].join(' + ')}
            {outfit.swing >= 8 ? ` · ${t('lab5.outfit.swing', { n: outfit.swing })}` : ''}
          </span>
        </p>
      )}
      {shift && (
        <p className="mx-4 mt-2 flex items-center gap-1.5 text-caption text-warning">
          <CloudSun aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="tabular truncate">
            {shift.kind === 'pop'
              ? t('lab5.shiftPop', { d: sign(shift.delta) })
              : t('lab5.shiftMax', { d: sign(shift.delta) })}
          </span>
        </p>
      )}
    </>
  );
}
