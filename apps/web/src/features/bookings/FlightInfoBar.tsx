import type { Booking } from '@trippocket/shared';
import {
  Bus,
  Clock,
  Luggage,
  MapPin,
  ParkingSquare,
  Sun,
  Ticket,
  type LucideIcon,
} from 'lucide-react';
import { useLab } from '../../data/labsStore';
import { SunSideLine } from './SunSideLine';
import { useState } from 'react';
import { useSettings } from '../../data/settingsStore';
import { flightInfoIds, type FlightInfoId } from '../../domain/flightInfo';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { useMinuteClock } from '../../shared/hooks/useMinuteClock';
import { CheckinOpenLine } from './CheckinOpenLine';
import { FlightLabLines } from './FlightLabLines';
import { AirportBus } from './AirportBus';
import { BaggageInfo } from './BaggageInfo';
import { FlightAirportInfo } from './FlightAirportInfo';
import { FlightDelay } from './FlightDelay';

const ICON: Record<FlightInfoId, LucideIcon> = {
  airport: MapPin,
  delay: Clock,
  checkin: Ticket,
  parking: ParkingSquare,
  baggage: Luggage,
  bus: Bus,
  sun: Sun,
};

/**
 * 항공 예약 카드 정보 버튼 (2026-12-15 사용자 요청): 볼 수 있는 정보만 작은 버튼으로 한 줄,
 * 누르면 그 아래 작은 칸에 하나만 보여 준다 (다시 누르면 닫힘). 지연·주차 등은 누를 때 받는다
 */
export function FlightInfoBar({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation();
  const flightDelay = useSettings((s) => s.flightDelay);
  const airportBus = useSettings((s) => s.airportBus);
  const sunSide = useLab('sunSideSeat');
  const now = useMinuteClock(b.kind === 'flight');
  const [open, setOpen] = useState<FlightInfoId | null>(null);
  const ids = flightInfoIds(
    b,
    { flightDelay, airportBus, checkinLab: true, sunSide },
    now.getTime(),
  );
  if (ids.length === 0) return null;
  const body = (id: FlightInfoId) => {
    switch (id) {
      case 'airport':
        return <FlightAirportInfo booking={b} />;
      case 'delay':
        return <FlightDelay booking={b} />;
      case 'checkin':
        return <CheckinOpenLine booking={b} />;
      case 'parking':
        return <FlightLabLines booking={b} />;
      case 'baggage':
        return <BaggageInfo booking={b} expanded />;
      case 'bus':
        return <AirportBus booking={b} />;
      case 'sun':
        return <SunSideLine booking={b} />;
    }
  };
  const shown = open && ids.includes(open) ? open : null;
  return (
    <div className="flex flex-col gap-2 border-t border-dashed border-line px-4 py-2">
      <div role="group" aria-label={t('flightInfo.label')} className="flex flex-wrap gap-1.5">
        {ids.map((id) => {
          const Icon = ICON[id];
          const on = shown === id;
          return (
            <button
              key={id}
              type="button"
              aria-expanded={on}
              onClick={() => setOpen(on ? null : id)}
              className={cn(
                'flex h-8 items-center gap-1 rounded-full border px-3 text-caption font-medium',
                on ? 'border-primary bg-primary-weak text-primary' : 'border-line text-fg-sub',
              )}
            >
              <Icon aria-hidden="true" className="size-3.5" />
              {t(`flightInfo.${id}`)}
            </button>
          );
        })}
      </div>
      {shown && (
        <div
          role="region"
          aria-label={t(`flightInfo.${shown}`)}
          className="rounded-btn bg-bg-subtle px-3 py-1.5 text-caption [&>*]:border-0! [&>*]:px-0! [&>*]:justify-start!"
        >
          {body(shown)}
          {/* 받는 중이거나 받은 값이 없으면 (칸 안 다른 것이 없을 때만 보임) */}
          <p className="hidden py-1 text-fg-muted only:block">{t('flightInfo.empty')}</p>
        </div>
      )}
    </div>
  );
}
