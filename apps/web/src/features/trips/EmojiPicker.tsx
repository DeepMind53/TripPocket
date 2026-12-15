import type { Destination } from '@trippocket/shared';
import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { emojiRows } from '../../shared/lib/emojiRows';
import { CITIES } from '../../data/cities';
import { citiesOfTrip } from '../../domain/cityEvents';
import {
  cleanStamp,
  iconMark,
  parseTripMark,
  STAMP_MAX,
  stampMark,
  stampSuggestions,
  TRIP_ICON_NAMES,
} from '../../shared/lib/tripMark';
import { TripMark } from '../../shared/ui';
import { useSettings } from '../../data/settingsStore';
import { useLab } from '../../data/labsStore';
import {
  conceptsMark,
  MAX_CONCEPTS,
  parseConcepts,
  toggleConcept,
  TRIP_CONCEPTS,
} from '../../domain/tripCover';
import { ConceptIcon } from './TripCoverArt';

const cell = (on: boolean) =>
  cn(
    'grid size-12 place-items-center rounded-btn border text-[24px]',
    on ? 'border-primary bg-primary-weak' : 'border-line bg-surface',
  );

/**
 * 여행 이모지 고르기 (사용자 요청 2026-10-27): 첫 줄 = 여행 나라(국기 + 그 나라 10종), 다음 줄 = 공통 10종.
 * 순서가 고정이라 눌러도 자리가 바뀌지 않는다.
 * 실험실 tripMark(2026-12-03)를 켜면 아래에 선 아이콘·글자 도장 줄 — 고르면 이모지 대신 보인다 (이모지는 글로 보낼 때 쓰려고 남김)
 */
export function EmojiPicker({
  countryCodes,
  value,
  onChange,
  mark,
  onMark,
  destinations = [],
  color,
  onColor,
}: {
  countryCodes: readonly string[];
  value: string;
  onChange: (emoji: string) => void;
  /** 고른 표시 (`cover.mark`) — 이모지를 고르면 undefined로 */
  mark?: string | undefined;
  onMark?: (mark: string | undefined) => void;
  destinations?: readonly Destination[];
  /** 여행 색 — 아이콘·도장을 이 색으로 */
  color?: string;
  /** 실험실 tripCover: 컨셉을 고르면 그 컨셉 색으로 */
  onColor?: (color: string) => void;
}) {
  const { t } = useTranslation();
  const lab = useSettings((st) => st.tripMark);
  const coverLab = useLab('tripCover');
  const concepts = parseConcepts(mark);
  const picked = parseTripMark(mark);
  // 여행 도시 특색 이모지 (2026-12-13 사용자 요청) — 도시마다 5~8개, 여러 도시면 이어서
  const cityEmojis = citiesOfTrip(destinations, CITIES).flatMap((c) => c.emojis);
  const { city, country, common } = emojiRows(countryCodes, value, cityEmojis);
  const pickEmoji = (e: string) => {
    onChange(e);
    // 컨셉 배지는 이모지와 같이 붙으니 남긴다 (2026-12-15)
    if (!concepts.length) onMark?.(undefined);
  };
  const row = (list: string[], label: string) =>
    list.length > 0 && (
      <div role="group" aria-label={label} className="contents">
        {list.map((e) => (
          <button
            key={e}
            type="button"
            aria-pressed={!picked && e === value}
            onClick={() => pickEmoji(e)}
            className={cell(!picked && e === value)}
          >
            {e}
          </button>
        ))}
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      {coverLab && onMark && (
        <div role="group" aria-label={t('tripCover.concept')} className="flex flex-wrap gap-2">
          {TRIP_CONCEPTS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={concepts.includes(c.id)}
              disabled={!concepts.includes(c.id) && concepts.length >= MAX_CONCEPTS}
              onClick={() => {
                // 여러 개 (모서리 4곳, 2026-12-15) — 처음 고른 컨셉 색을 여행 색으로
                if (!concepts.length) onColor?.(c.color);
                onMark(conceptsMark(toggleConcept(concepts, c.id)));
              }}
              className={cn(
                'flex h-12 items-center gap-1.5 rounded-btn border px-3 text-caption disabled:opacity-40',
                concepts.includes(c.id)
                  ? 'border-primary bg-primary-weak'
                  : 'border-line bg-surface',
              )}
            >
              <span style={{ color: c.color }} className="text-[18px] leading-none">
                <ConceptIcon id={c.id} />
              </span>
              {t(`tripCover.c.${c.id}`)}
            </button>
          ))}
          {concepts.length >= MAX_CONCEPTS && (
            <p className="w-full text-caption text-fg-muted">{t('tripCover.max')}</p>
          )}
        </div>
      )}
      {/* 줄마다 끝이 비지 않게 한 흐름으로 이어 붙인다 (2026-12-15 사용자 요청) — 줄 묶음은 보조기기용으로만 */}
      <div className="flex flex-wrap gap-2">
        {row(city, t('newTrip.emojiCity'))}
        {row(country, t('newTrip.emojiCountry'))}
        {row(common, t('newTrip.emojiCommon'))}
        {lab && onMark && (
          <MarkRows mark={mark} onMark={onMark} destinations={destinations} color={color} />
        )}
      </div>
    </div>
  );
}

function MarkRows({
  mark,
  onMark,
  destinations,
  color,
}: {
  mark: string | undefined;
  onMark: (mark: string | undefined) => void;
  destinations: readonly Destination[];
  color: string | undefined;
}) {
  const { t } = useTranslation();
  const suggestions = stampSuggestions(destinations);
  const picked = parseTripMark(mark);
  const pickedStamp = picked?.kind === 'stamp' ? picked.text : '';
  // 직접 입력 칸: 후보에 없는 글자를 골랐으면 처음부터 그 글자
  const [custom, setCustom] = useState(
    pickedStamp && !suggestions.includes(pickedStamp) ? pickedStamp : '',
  );
  const tint = color ? { color } : undefined;
  return (
    <>
      <div role="group" aria-label={t('newTrip.markIcon')} className="contents">
        {TRIP_ICON_NAMES.map((name) => {
          const on = picked?.kind === 'icon' && picked.name === name;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              aria-label={t(`tripIcon.${name}`)}
              onClick={() => onMark(iconMark(name))}
              className={cell(on)}
              style={tint}
            >
              <TripMark cover={{ mark: iconMark(name) }} />
            </button>
          );
        })}
      </div>
      <div role="group" aria-label={t('newTrip.markStamp')} className="contents">
        {suggestions.map((s) => {
          const on = pickedStamp === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              aria-label={t('newTrip.stampOption', { text: s })}
              onClick={() => onMark(stampMark(s))}
              className={cell(on)}
              style={tint}
            >
              <TripMark cover={{ mark: stampMark(s) }} />
            </button>
          );
        })}
        <input
          value={custom}
          aria-label={t('newTrip.stampInput')}
          placeholder={t('newTrip.stampInput')}
          onChange={(e) => {
            const v = cleanStamp(e.target.value);
            setCustom(v);
            onMark(v ? stampMark(v) : undefined);
          }}
          maxLength={STAMP_MAX * 2}
          className={cn(
            'h-12 w-28 rounded-btn border bg-bg-subtle px-3 text-body-1 font-semibold outline-none focus:border-primary',
            custom && pickedStamp === custom ? 'border-primary' : 'border-line',
          )}
        />
      </div>
    </>
  );
}
