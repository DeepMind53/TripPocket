import type { Booking, ItineraryItem } from '@trippocket/shared';
import { BedDouble, CarTaxiFront, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { BottomSheet, IconButton } from '../../shared/ui';
import { TaxiCard } from '../phrases/TaxiCard';

type Target = {
  key: string;
  name: string;
  address?: string | undefined;
  googlePlaceId?: string | undefined;
  coords?: { lat: number; lng: number } | undefined;
  stay?: boolean;
};

/**
 * 여행 모드 [택시] (실험실 "택시 카드 바로 열기", docs/35 B16, 해외만): 오늘 남은 장소 + 숙소를 골라 바로 택시 카드
 */
export function TaxiPickButton({
  items,
  stay,
  countryCode,
}: {
  /** 오늘 남은 일정 (지금 이후, 순서대로) */
  items: ItineraryItem[];
  stay: Booking | undefined;
  countryCode: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<Target | null>(null);
  const targets: Target[] = [
    ...items
      .filter((i) => i.place?.name || i.place?.address)
      .map((i) => ({
        key: i.id,
        name: i.place?.name ?? i.title,
        address: i.place?.address,
        googlePlaceId: i.place?.googlePlaceId,
        // Google에서 받은 좌표는 넘기지 않는다 (TaxiCard 설명 — Google 약관)
        coords: i.place?.coordsSource === 'google' ? undefined : i.place?.coords,
      })),
    ...(stay
      ? [
          {
            key: `stay-${stay.id}`,
            name: stay.title,
            address: stay.details?.address,
            coords: stay.start.coords,
            stay: true,
          },
        ]
      : []),
  ];
  if (targets.length === 0) return null;
  return (
    <>
      <IconButton
        label={t('taxiPick.button')}
        icon={<CarTaxiFront />}
        onClick={() => setOpen(true)}
      />
      {open && (
        <BottomSheet open onOpenChange={setOpen} title={t('taxiPick.title')} autoFocusInput={false}>
          <ul className="flex flex-col divide-y divide-line pb-2">
            {targets.map((x) => (
              <li key={x.key}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setPick(x);
                  }}
                  className="flex min-h-12 w-full items-center gap-3 text-left"
                >
                  {x.stay ? (
                    <BedDouble aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  ) : (
                    <MapPin aria-hidden="true" className="size-5 shrink-0 text-fg-sub" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-body-1">
                    {x.stay ? `${t('taxiPick.stay')} · ${x.name}` : x.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}
      {pick && (
        <TaxiCard
          open
          onClose={() => setPick(null)}
          countryCode={countryCode}
          name={pick.name}
          address={pick.address}
          googlePlaceId={pick.googlePlaceId}
          coords={pick.coords}
        />
      )}
    </>
  );
}
