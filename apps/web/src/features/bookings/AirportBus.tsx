import { findAirport, type Booking } from '@trippocket/shared';
import { Bus } from 'lucide-react';
import { useState } from 'react';
import { useSettings } from '../../data/settingsStore';
import { busAirportsOf } from '../../domain/airportBus';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { AirportBusList } from './AirportBusList';

/**
 * 설정 "공항 버스" (인천국제공항공사 15095045 · 한국공항공사 15158690): 국내 공항 항공 예약 카드에
 * [○○ 공항 버스] → 그 공항 버스 노선 시트 (번호·첫차·막차·요금, 글자로 찾기).
 * 공항 코드만 서버로 보내고, 받은 노선은 이 기기에 7일 둔다 (노선은 거의 안 바뀜)
 */
export function AirportBus({ booking }: { booking: Booking }) {
  const on = useSettings((s) => s.airportBus);
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const codes = on ? busAirportsOf(booking) : [];
  if (codes.length === 0) return null;
  const name = (c: string) => findAirport(c)?.name ?? c;
  return (
    <div className="flex justify-end gap-3 border-t border-dashed border-line px-4">
      {codes.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => setOpen(c)}
          className="flex h-10 items-center gap-1 text-caption font-medium text-primary"
        >
          <Bus aria-hidden="true" className="size-4" />
          {t('airportBus.open', { name: name(c) })}
        </button>
      ))}
      {open && (
        <BottomSheet
          open
          onOpenChange={(v) => !v && setOpen(null)}
          title={t('airportBus.open', { name: name(open) })}
          autoFocusInput={false}
        >
          <AirportBusList iata={open} />
        </BottomSheet>
      )}
    </div>
  );
}
