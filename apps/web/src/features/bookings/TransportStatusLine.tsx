import type { FerrySailing } from '@trippocket/shared';
import { todayIn } from '@trippocket/shared';
import { Ship, TrainFront } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getFerry, getTrainRun } from '../../data/api/transport';
import { useLab } from '../../data/labsStore';
import {
  shouldAsk,
  trainView,
  type TrainPoint,
  type TrainView,
  type TransportTarget,
} from '../../domain/transportStatus';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { InlineIcon } from '../../shared/ui/InlineIcon';

type Got = { key: string; train: TrainView | null } | { key: string; ferry: FerrySailing[] };

/** 5분마다 다시 묻는다 (기기·서버 모두 5분 보관이라 그보다 자주 묻지 않음) */
const REFRESH_MS = 5 * 60_000;

/**
 * 실험실 "열차 운행 정보"·"여객선 운항 상태" (2026-12-12): 예약 카드·일정 아래 한 줄.
 * 받은 값과 출처만 — 지연·결항 같은 판단 문구는 붙이지 않는다 (docs/33 §0-6)
 */
export function TransportStatusLine({
  target,
  className,
}: {
  target: TransportTarget | null;
  className?: string | undefined;
}) {
  const { t } = useTranslation();
  const trainOn = useLab('trainRun');
  const ferryOn = useLab('ferryStatus');
  const on =
    !!target &&
    (target.kind === 'train' ? trainOn : ferryOn) &&
    shouldAsk(target, todayIn('Asia/Seoul'));
  const key = on ? JSON.stringify(target) : '';
  const [got, setGot] = useState<Got | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;
    const id = setInterval(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, [key]);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const tg = JSON.parse(key) as TransportTarget;
    if (tg.kind === 'train')
      void getTrainRun(tg.no, tg.date).then(
        (run) => alive && setGot({ key, train: run ? trainView(run, tg.from, tg.to) : null }),
      );
    else void getFerry(tg.date, tg.text, tg.time).then((ferry) => alive && setGot({ key, ferry }));
    return () => {
      alive = false;
    };
  }, [key, tick]);

  if (!key || !got || got.key !== key) return null;
  const box = cn(
    'tabular border-t border-dashed border-line px-4 py-1.5 text-caption text-fg-sub',
    className,
  );

  if ('train' in got) {
    const v = got.train;
    if (!v) return null;
    const point = (p: TrainPoint | undefined, which: 'dep' | 'arr') =>
      p
        ? t(`transitStatus.${which}`, { station: p.station, time: p.time }) +
          (p.plan ? ` ${t('transitStatus.planned', { time: p.plan })}` : '')
        : null;
    const text = [
      t(v.actual ? 'transitStatus.trainActual' : 'transitStatus.trainPlan'),
      point(v.dep, 'dep'),
      point(v.arr, 'arr'),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <p className={box}>
        <InlineIcon icon={TrainFront} />
        {text}
        <span className="ml-1 text-micro text-fg-muted">{t('transitStatus.trainSource')}</span>
      </p>
    );
  }

  if (!got.ferry.length) return null;
  return (
    <div className={cn(box, 'flex flex-col gap-0.5')}>
      {got.ferry.map((s) => (
        <p key={`${s.ship}|${s.sailTm}|${s.from ?? ''}`}>
          <InlineIcon icon={Ship} />
          {s.from && s.to
            ? t('transitStatus.ferryLine', {
                status: s.status,
                time: s.sailTm,
                from: s.from,
                to: s.to,
              })
            : t('transitStatus.ferryRoute', { status: s.status, time: s.sailTm, route: s.route })}
          <span className="ml-1 text-micro text-fg-muted">
            {s.at ? t('transitStatus.ferryAt', { ship: s.ship, time: s.at }) : s.ship}
          </span>
        </p>
      ))}
      <span className="text-micro text-fg-muted">{t('transitStatus.ferrySource')}</span>
    </div>
  );
}
