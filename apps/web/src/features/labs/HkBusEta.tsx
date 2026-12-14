import { Bus } from 'lucide-react';
import { useState } from 'react';
import { labInfoApi, type HkBusEta as Eta } from '../../data/api/labInfo';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { Button } from '../../shared/ui';

/**
 * 실험실 "홍콩 버스 도착" (2026-12-14): 홍콩 일정 상세에서 [근처 버스 도착 보기]를 누르면
 * 장소에서 가장 가까운 구룡버스 정류장(400m 안)의 노선마다 다음 버스. 누를 때만 장소 좌표(약 100m)를 서버로
 */
export function HkBusEta({
  countryCode,
  coords,
}: {
  countryCode: string | undefined;
  coords: { lat: number; lng: number } | undefined;
}) {
  const { t } = useTranslation();
  const on = useLab('hkBus');
  const [state, setState] = useState<Eta | null | 'busy' | 'failed' | undefined>(undefined);
  if (!on || countryCode !== 'HK' || !coords) return null;
  const load = () => {
    setState('busy');
    void labInfoApi.hkBus(coords).then((r) => setState(r === undefined ? 'failed' : r));
  };
  if (state === undefined || state === 'busy')
    return (
      <Button
        variant="secondary"
        className="self-start"
        loading={state === 'busy'}
        leading={<Bus aria-hidden="true" className="size-4" />}
        onClick={load}
      >
        {t('labx.hkBusButton')}
      </Button>
    );
  return (
    <section
      aria-label={t('labx.hkBusButton')}
      className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2 text-caption"
    >
      {state === 'failed' ? (
        <span className="text-fg-sub">{t('labx.hkBusFailed')}</span>
      ) : state === null ? (
        <span className="text-fg-sub">{t('labx.hkBusNone')}</span>
      ) : (
        <>
          <span className="font-semibold text-fg">
            {t('labx.hkBusStop', { stop: state.stop, m: state.meters })}
          </span>
          {state.arrivals.length ? (
            state.arrivals.map((a) => (
              <span key={`${a.route}-${a.dest}`} className="tabular text-fg-sub">
                {a.min === 0
                  ? t('labx.hkBusSoon', { route: a.route, dest: a.dest })
                  : t('labx.hkBusRow', { route: a.route, dest: a.dest, min: a.min })}
              </span>
            ))
          ) : (
            <span className="text-fg-sub">{t('labx.hkBusEmpty')}</span>
          )}
          <span className="text-micro text-fg-muted">{t('labx.hkBusSource')}</span>
        </>
      )}
    </section>
  );
}
