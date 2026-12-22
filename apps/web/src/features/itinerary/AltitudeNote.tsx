import { Mountain } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';

/** 고산병 주의를 보이는 높이 (m) */
export const HIGH_ALTITUDE_M = 2500;

/**
 * 실험실 "높은 곳 주의" (altitudeNote, 2026-12-22): 일정 장소가 해발 2,500m를 넘으면 한 줄.
 * 고도는 누를 때(상세를 열 때) 한 번 받아 기기에 계속 저장 (data/services/labExtras.ts)
 */
export function AltitudeNote({ coords }: { coords: { lat: number; lng: number } }) {
  const on = useLab('altitudeNote');
  const key = `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}`;
  // 받은 고도는 어느 좌표 것인지 함께 (다른 일정으로 넘기면 예전 값을 안 보이게)
  const [got, setGot] = useState<{ key: string; m: number | null } | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    void import('../../data/services/labExtras')
      .then((s) => s.getElevation(coords.lat, coords.lng))
      .then((v) => {
        if (alive) setGot({ key, m: v });
      });
    return () => {
      alive = false;
    };
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps -- 좌표는 key로 비교
  const m = got?.key === key ? got.m : null;
  if (!on || m === null || m < HIGH_ALTITUDE_M) return null;
  return <AltitudeLine m={m} />;
}

export function AltitudeLine({ m }: { m: number }) {
  const { t } = useTranslation();
  return (
    <p className="flex items-start gap-2 rounded-card bg-bg-subtle px-3 py-2 text-caption whitespace-pre-line text-fg-sub">
      <Mountain aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      <span>
        <span className="font-medium text-fg">
          {t('altitude.head', { m: m.toLocaleString('ko-KR') })}
        </span>
        {'\n'}
        {t('altitude.tip')}
      </span>
    </p>
  );
}
