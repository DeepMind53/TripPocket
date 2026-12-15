import type { TripConceptId, TripRing } from '../../domain/tripCover';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import TripCoverArt from './TripCoverArt';

type SampleKey =
  'tokyo' | 'europe' | 'jeju' | 'danang' | 'osaka' | 'ny' | 'bangkok' | 'paris' | 'home';
interface Ex {
  key: SampleKey;
  color: string;
  emoji: string;
  concepts: TripConceptId[];
  ring: TripRing | null;
  onColor?: boolean;
}
const EXAMPLES: Ex[] = [
  {
    key: 'tokyo',
    color: '#FF6B4A',
    emoji: '🍣',
    concepts: ['food'],
    ring: { stage: 'before', ratio: 0.3 },
  },
  {
    key: 'europe',
    color: '#2F6BFF',
    emoji: '🏰',
    concepts: ['city', 'shopping'],
    ring: { stage: 'before', ratio: 0.8 },
  },
  {
    key: 'jeju',
    color: '#3BA55C',
    emoji: '🍊',
    concepts: ['nature', 'family', 'activity'],
    ring: { stage: 'during', ratio: 0.5 },
  },
  {
    key: 'danang',
    color: '#12B5A5',
    emoji: '🏖️',
    concepts: ['rest', 'food', 'family', 'activity'],
    ring: { stage: 'during', ratio: 0.25 },
  },
  {
    key: 'osaka',
    color: '#9B5CFF',
    emoji: '🍜',
    concepts: [],
    ring: { stage: 'before', ratio: 0 },
  },
  { key: 'ny', color: '#5A6B85', emoji: '🗽', concepts: ['business'], ring: null },
  {
    key: 'bangkok',
    color: '#F5A524',
    emoji: '🛺',
    concepts: ['shopping', 'food'],
    ring: { stage: 'past', ratio: 1 },
  },
  {
    key: 'paris',
    color: '#E5488A',
    emoji: '🗼',
    concepts: ['family', 'city', 'food'],
    ring: { stage: 'past', ratio: 1 },
  },
  {
    key: 'home',
    color: '#FF6B4A',
    emoji: '🍣',
    concepts: ['food', 'rest'],
    ring: { stage: 'during', ratio: 0.75 },
    onColor: true,
  },
];

/** 실험실 tripCover [샘플]: 이모지 + 컨셉 배지 0~4개, 홈 색 카드 */
export function TripCoverSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-3 gap-x-2 gap-y-3">
        {EXAMPLES.map((ex) => (
          <li key={ex.key} className="flex flex-col items-center gap-1.5 text-center">
            <span
              aria-hidden="true"
              className={cn('grid size-14 place-items-center rounded-btn text-[28px]')}
              style={{ background: ex.onColor ? ex.color : `${ex.color}22` }}
            >
              <TripCoverArt
                emoji={ex.emoji}
                concepts={ex.concepts}
                ring={ex.ring}
                color={ex.color}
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
