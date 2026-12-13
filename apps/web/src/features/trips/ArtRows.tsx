import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { picName, picRows, picSrc } from '../../shared/art';
import { artMark, parseTripMark } from '../../shared/lib/tripMark';

type Variant = 'p' | 's';

/**
 * 여행 그림 줄 (실험실 tripArt): 고른 도시 그림 → 그 나라 그림.
 * 그림은 실제 사진을 밑그림으로 만든 실물·스케치 두 가지 — 위 단추로 고른다 (2026-12-14 사용자 결정).
 * 고르면 표시는 그림, 이모지는 그대로 (글로 보낼 때·예전 앱)
 */
export default function ArtRows({
  cityIds,
  countryCodes,
  mark,
  emoji,
  onPick,
}: {
  cityIds: readonly string[];
  countryCodes: readonly string[];
  mark: string | undefined;
  emoji: string;
  onPick: (mark: string, emoji: string) => void;
}) {
  const { t } = useTranslation();
  const picked = parseTripMark(mark);
  const pickedId = picked?.kind === 'art' ? picked.id : '';
  const [variant, setVariant] = useState<Variant>(pickedId.endsWith('-s') ? 's' : 'p');
  const { city, country } = picRows(cityIds, countryCodes);
  if (city.length + country.length === 0) return null;
  const row = (list: string[], label: string) =>
    list.length > 0 && (
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {list.map((code) => {
          const id = `${code}-${variant}`;
          const on = id === pickedId;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={on}
              aria-label={picName(code)}
              onClick={() => onPick(artMark(id), emoji)}
              className={cn(
                'size-14 overflow-hidden rounded-btn border-2 p-0.5',
                on ? 'border-primary' : 'border-transparent',
              )}
            >
              <img
                src={picSrc(id) ?? ''}
                alt=""
                loading="lazy"
                draggable={false}
                className="size-full rounded-[6px] object-cover"
              />
            </button>
          );
        })}
      </div>
    );
  return (
    <>
      <div role="radiogroup" aria-label={t('newTrip.artKind')} className="flex gap-2">
        {(['p', 's'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={variant === v}
            onClick={() => setVariant(v)}
            className={cn(
              'rounded-full border px-3 py-1 text-caption',
              variant === v ? 'border-primary bg-primary-weak text-primary' : 'border-line',
            )}
          >
            {t(v === 'p' ? 'newTrip.artPhoto' : 'newTrip.artSketch')}
          </button>
        ))}
      </div>
      {row(city, t('newTrip.artCity'))}
      {row(country, t('newTrip.artCountry'))}
    </>
  );
}
