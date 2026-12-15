import { todayIn, type Booking } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { labInfoApi, type ParkingLot } from '../../data/api/labInfo';
import { airportCode } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';

/** 주차 정보가 있는 국내 공항 (인천 + 한국공항공사 14곳, 서버 services/airportParking.ts와 같게) */
const PARKING = new Set('ICN GMP PUS CJU TAE CJJ KWJ RSU USN KPO WJU YNY MWX HIN KUV'.split(' '));

/**
 * 항공 예약 카드의 줄 (2026-12-14):
 * - "공항 주차장 남은 자리": 국내 공항 출발 날(한국 날짜)에 주차장마다 남은 자리
 * 지금 값이라 저장하지 않는다 — 오프라인·실패면 숨김
 */
export function FlightLabLines({ booking: b }: { booking: Booking }) {
  const parkOn = true; /* 2026-12-14 정식, 늘 켜짐 */
  const from = airportCode(b.start.place);
  const parkAt =
    parkOn && from && PARKING.has(from) && b.start.date === todayIn('Asia/Seoul') ? from : null;
  return <>{parkAt && navigator.onLine && <Parking airport={parkAt} />}</>;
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
