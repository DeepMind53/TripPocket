import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { ART, artMarkup, artRows } from '../../shared/art';
import { artMark, parseTripMark } from '../../shared/lib/tripMark';

/**
 * 직접 그린 그림 줄 (실험실 tripArt, 2026-12-13 사용자 요청): 고른 도시 그림 → 그 나라 그림.
 * 고르면 표시는 그림, 이모지는 그 그림의 대신 이모지 (글로 보낼 때·예전 앱)
 */
export default function ArtRows({
  cityIds,
  countryCodes,
  mark,
  onPick,
}: {
  cityIds: readonly string[];
  countryCodes: readonly string[];
  mark: string | undefined;
  onPick: (mark: string, emoji: string) => void;
}) {
  const { t } = useTranslation();
  const picked = parseTripMark(mark);
  const pickedId = picked?.kind === 'art' ? picked.id : '';
  const { city, country } = artRows(cityIds, countryCodes);
  const row = (list: string[], label: string) =>
    list.length > 0 && (
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {list.map((id) => {
          const on = id === pickedId;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              aria-label={ART[id]!.name}
              onClick={() => onPick(artMark(id), ART[id]!.emoji)}
              className={cn(
                'grid size-14 place-items-center rounded-btn border p-1',
                on ? 'border-primary bg-primary-weak' : 'border-line bg-surface',
              )}
            >
              <span
                aria-hidden="true"
                className="block size-full [&>svg]:size-full"
                // reason: 앱에 든 고정 SVG 글만 (shared/art, art.test.ts가 확인)
                dangerouslySetInnerHTML={{ __html: artMarkup(id) ?? '' }}
              />
            </button>
          );
        })}
      </div>
    );
  return (
    <>
      {row(city, t('newTrip.artCity'))}
      {row(country, t('newTrip.artCountry'))}
    </>
  );
}
