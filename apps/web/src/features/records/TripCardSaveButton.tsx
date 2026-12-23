import { nightsBetween, type Trip } from '@trippocket/shared';
import { ImageDown } from 'lucide-react';
import { useState } from 'react';
import { useTripsData } from '../../data/hooks';
import { travelStats } from '../../domain/tripStats';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { tripCardSvg, tripRange, type TripCardData } from './tripCard';

/**
 * 여행 요약 카드 저장 (실험실 tripCard, 2026-11-10 → 2026-12-23 다녀온 여행 카드 안으로): 탑승권 모양 PNG.
 * PNG로 바꾸고 저장하는 코드는 누를 때만 불러온다
 */
export function TripCardSaveButton({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const data = useTripsData([trip.id]);
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (!data) return;
    setBusy(true);
    const s = travelStats([trip], data.items, data.bookings);
    const days = nightsBetween(trip.startDate, trip.endDate) + 1;
    const card: TripCardData = {
      title: trip.title,
      cities: trip.destinations.map((d) => d.name).join(' · '),
      range: tripRange(trip.startDate, trip.endDate),
      days,
      brand: 'TripPocket',
      facts: [
        [t('records.days'), t('travelReview.days', { n: days })],
        [t('travelReview.places'), t('travelReview.count', { n: s.places })],
        [t('tripCard.moved'), t('travelReview.km', { n: Math.round(s.walkKm + s.transitKm) })],
      ],
    };
    void Promise.all([import('./stampSheet'), import('../backup/backupUtils')])
      .then(async ([png, files]) => {
        const blob = await png.svgToPng(tripCardSvg(card));
        if (await files.saveFile('trippocket-trip.png', blob, trip.title, 'image/png'))
          toast(t('tripCard.saved'));
      })
      .catch(() => toast(t('records.stampFailed')))
      .finally(() => setBusy(false));
  };

  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={!data || busy}
      onClick={save}
      aria-label={t('tripCard.saveOf', { title: trip.title })}
      leading={<ImageDown aria-hidden="true" className="size-4" />}
    >
      {t('tripCard.title')}
    </Button>
  );
}
