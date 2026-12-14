import { addDays, todayIn, type Booking } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { labInfoApi, type ParkingLot, type UsAirportDelay } from '../../data/api/labInfo';
import { airportCode } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';
import { CheckinOpenLine } from './CheckinOpenLine';

/** 주차 정보가 있는 국내 공항 (인천 + 한국공항공사 14곳, 서버 services/airportParking.ts와 같게) */
const PARKING = new Set('ICN GMP PUS CJU TAE CJJ KWJ RSU USN KPO WJU YNY MWX HIN KUV'.split(' '));

/**
 * 항공 예약 카드의 실험실 줄 (2026-12-14):
 * - "미국 공항 지연": 출발·도착 공항이 FAA 지연·출발 정지 목록에 있으면 (출발·도착 날 앞뒤 하루만)
 * - "공항 주차장 남은 자리": 국내 공항 출발 날(한국 날짜)에 주차장마다 남은 자리
 * 지금 값이라 저장하지 않는다 — 오프라인·실패면 숨김
 */
export function FlightLabLines({ booking: b }: { booking: Booking }) {
  const usOn = true; /* 2026-12-14 정식, 늘 켜짐 */
  const parkOn = true; /* 2026-12-14 정식, 늘 켜짐 */
  const from = airportCode(b.start.place);
  const to = airportCode(b.end?.place);
  const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const near = [b.start.date, b.end?.date].some(
    (d) => d && d >= addDays(today, -1) && d <= addDays(today, 1),
  );
  const codes = [from, to].filter((c): c is string => !!c);
  const parkAt =
    parkOn && from && PARKING.has(from) && b.start.date === todayIn('Asia/Seoul') ? from : null;
  return (
    <>
      {usOn && near && codes.length > 0 && <UsDelays codes={codes.join(',')} />}
      {parkAt && navigator.onLine && <Parking airport={parkAt} />}
      <CheckinOpenLine booking={b} />
    </>
  );
}

function UsDelays({ codes }: { codes: string }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<UsAirportDelay[]>([]);
  useEffect(() => {
    let alive = true;
    const want = codes.split(',');
    void labInfoApi.usAirports().then((all) => {
      if (alive) setRows((all ?? []).filter((d) => want.includes(d.airport)));
    });
    return () => {
      alive = false;
    };
  }, [codes]);
  if (!rows.length) return null;
  const text = (d: UsAirportDelay) => {
    if (d.kind === 'groundStop')
      return d.until
        ? t('labx.us.groundStopUntil', { airport: d.airport, until: d.until })
        : t('labx.us.groundStop', { airport: d.airport });
    if (d.kind === 'groundDelay' && d.avgMin !== undefined)
      return t('labx.us.groundDelay', { airport: d.airport, min: d.avgMin });
    if ((d.kind === 'departure' || d.kind === 'arrival') && d.avgMin !== undefined)
      return t(`labx.us.${d.kind}`, {
        airport: d.airport,
        min: d.avgMin,
        max: d.maxMin ?? d.avgMin,
      });
    return t('labx.us.some', { airport: d.airport });
  };
  return (
    <div className="flex flex-col gap-0.5 border-t border-dashed border-line px-4 py-2 text-caption">
      {rows.map((d, i) => (
        <span key={`${d.airport}-${d.kind}-${i}`} className="font-medium text-fg">
          {text(d)}
        </span>
      ))}
      <span className="text-micro text-fg-muted">{t('labx.usSource')}</span>
    </div>
  );
}

function Parking({ airport }: { airport: string }) {
  const { t } = useTranslation();
  const [lots, setLots] = useState<ParkingLot[]>([]);
  useEffect(() => {
    let alive = true;
    void labInfoApi.parking(airport).then((l) => alive && setLots(l ?? []));
    return () => {
      alive = false;
    };
  }, [airport]);
  if (!lots.length) return null;
  return (
    <div className="flex flex-col gap-0.5 border-t border-dashed border-line px-4 py-2 text-caption">
      <span className="font-medium text-fg-sub">{t('labx.parkingTitle', { airport })}</span>
      {lots.map((l) => {
        const free = l.total - l.used;
        return (
          <span key={l.name} className="tabular text-fg">
            {free > 0
              ? t('labx.parkingRow', { name: l.name, free: free.toLocaleString('ko') })
              : t('labx.parkingFull', { name: l.name })}
          </span>
        );
      })}
    </div>
  );
}
