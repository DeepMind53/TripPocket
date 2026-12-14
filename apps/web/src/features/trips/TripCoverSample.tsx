import { routeShape, stampShape, type TripConceptId } from '../../domain/tripCover';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import TripCoverArt from './TripCoverArt';

type P = readonly [number, number];
const pts = (list: readonly P[]) => routeShape(list.map(([lat, lng]) => ({ lat, lng })));

// 샘플 좌표 (실제 여행지 대략 위치)
const TOKYO: P[] = [
  [35.681, 139.767],
  [35.714, 139.797],
  [35.71, 139.81],
  [35.659, 139.7],
  [35.666, 139.729],
  [35.627, 139.776],
];
const EUROPE: P[] = [
  [48.857, 2.352],
  [50.85, 4.352],
  [52.37, 4.895],
  [52.52, 13.405],
  [50.075, 14.438],
  [48.208, 16.373],
];
const JEJU: P[] = [
  [33.5, 126.53],
  [33.46, 126.93],
  [33.25, 126.56],
  [33.24, 126.31],
  [33.39, 126.24],
  [33.5, 126.53],
];
const DANANG: P[] = [
  [16.054, 108.202],
  [16.06, 108.247],
  [15.996, 108.264],
  [15.88, 108.335],
];
const OSAKA: P[] = [
  [34.669, 135.501],
  [34.687, 135.526],
  [34.652, 135.506],
  [34.665, 135.432],
];
const BANGKOK: P[] = [
  [13.751, 100.493],
  [13.744, 100.534],
  [13.746, 100.56],
  [13.723, 100.523],
];
const PARIS: P[] = [
  [48.858, 2.294],
  [48.861, 2.336],
  [48.853, 2.35],
  [48.886, 2.343],
];

type SampleKey =
  | 'tokyoFood'
  | 'europeCity'
  | 'jejuNature'
  | 'danangRest'
  | 'osakaEmoji'
  | 'nyBusiness'
  | 'bangkokPast'
  | 'parisPast'
  | 'tokyoHome';
interface Ex {
  key: SampleKey;
  color: string;
  route: P[] | null;
  concept: TripConceptId | null;
  emoji: string;
  stamp?: { text: string; date: string; country: string };
  onColor?: boolean;
}
const EXAMPLES: Ex[] = [
  { key: 'tokyoFood', color: '#FF6B4A', route: TOKYO, concept: 'food', emoji: '🍣' },
  { key: 'europeCity', color: '#2F6BFF', route: EUROPE, concept: 'city', emoji: '🇪🇺' },
  { key: 'jejuNature', color: '#3BA55C', route: JEJU, concept: 'nature', emoji: '🍊' },
  { key: 'danangRest', color: '#12B5A5', route: DANANG, concept: 'rest', emoji: '🏖️' },
  { key: 'osakaEmoji', color: '#9B5CFF', route: OSAKA, concept: null, emoji: '🍜' },
  { key: 'nyBusiness', color: '#5A6B85', route: null, concept: 'business', emoji: '🗽' },
  {
    key: 'bangkokPast',
    color: '#F5A524',
    route: BANGKOK,
    concept: 'shopping',
    emoji: '🛺',
    stamp: { text: '방콕', date: '23.11', country: 'TH' },
  },
  {
    key: 'parisPast',
    color: '#E5488A',
    route: PARIS,
    concept: 'family',
    emoji: '🗼',
    stamp: { text: '파리', date: '24.05', country: 'FR' },
  },
  { key: 'tokyoHome', color: '#FF6B4A', route: TOKYO, concept: 'food', emoji: '🍣', onColor: true },
];

/** 실험실 tripCover [샘플]: 노선·컨셉·이모지·도장·홈 색 카드 조합 여러 개 */
export function TripCoverSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-3 gap-x-2 gap-y-3">
        {EXAMPLES.map((ex) => (
          <li key={ex.key} className="flex flex-col items-center gap-1.5 text-center">
            <span
              aria-hidden="true"
              className={cn(
                'grid size-14 place-items-center rounded-btn text-[28px]',
                ex.onColor && 'text-white',
              )}
              style={{ background: ex.onColor ? ex.color : `${ex.color}22` }}
            >
              <TripCoverArt
                color={ex.color}
                route={ex.route ? pts(ex.route) : null}
                concept={ex.concept}
                emoji={ex.emoji}
                stamp={
                  ex.stamp
                    ? {
                        text: ex.stamp.text,
                        date: ex.stamp.date,
                        shape: stampShape(ex.stamp.country),
                      }
                    : null
                }
                {...(ex.onColor ? { onColor: true } : {})}
              />
            </span>
            <span className="text-micro whitespace-pre-line text-fg-sub">
              {t(`tripCover.sample.${ex.key}`)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-caption whitespace-pre-line text-fg-sub">{t('tripCover.sampleNote')}</p>
    </div>
  );
}
