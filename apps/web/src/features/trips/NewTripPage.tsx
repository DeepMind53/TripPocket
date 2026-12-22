import {
  flagEmoji,
  popularCities,
  searchPlaces,
  todayIn,
  UNDATED_DATE,
  type Destination,
  type PlaceHit,
} from '@trippocket/shared';
import { Check, Globe, MapPin, Plus, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { PassportBanner } from '../common/PassportBanner';
import { useNavigate, useSearchParams } from 'react-router';
import { tripRepo } from '../../data/repositories/tripRepo';
import { COVER_COLORS, DEFAULT_EMOJIS } from '../../shared/lib/coverColors';
import { EmojiPicker } from './EmojiPicker';
import { CityWiki } from './CityWiki';
import { BestMonths } from './BestMonths';
import { focusField } from '../../shared/lib/reveal';
import { formatMonthDay, formatTripLength } from '../../shared/lib/dateFormat';
import type { DateRange } from '../../shared/lib/dateRange';
import { Button, Chip, TopBar, toast } from '../../shared/ui';
import { TripCalendar } from './TripCalendar';

type Step = 1 | 2 | 3;

/**
 * S-03 여행 만들기 — 한 화면 한 질문 (docs/05 §3).
 * 단계는 주소(?step=)로 관리해서 휴대폰 뒤로가기 = 이전 단계, 입력값은 그대로 유지된다.
 * 만든 뒤에는 단계 기록을 걷어내서, 여행 화면에서 뒤로가기 하면 만들기 전 화면으로 돌아간다.
 */
export function NewTripPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // 주소를 손으로 고쳐 ?step=9처럼 들어와도 빈 화면이 되지 않게 1~3으로 맞춘다
  const rawStep = Number(params.get('step'));
  const step: Step = rawStep === 2 || rawStep === 3 ? rawStep : 1;

  const [undated, setUndated] = useState(false);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [range, setRange] = useState<DateRange>({ start: null, end: null });
  const [title, setTitle] = useState<string | null>(null); // null = 아직 안 고침 → 기본 제안 사용
  const [emoji, setEmoji] = useState<string | null>(null);
  const [mark, setMark] = useState<string | undefined>(undefined);
  const [color, setColor] = useState<string>(COVER_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const createdId = useRef<string | null>(null);

  // 새로고침 등으로 입력값 없이 중간 단계에 들어오면 처음으로
  useEffect(() => {
    if (step > 1 && destinations.length === 0 && !createdId.current) {
      setParams({}, { replace: true });
    }
  }, [step, destinations.length, setParams]);

  // 단계 기록을 1단계까지 걷어낸 뒤, 그 자리를 여행 화면으로 바꾼다
  useEffect(() => {
    if (createdId.current && step === 1) {
      void navigate(`/trips/${createdId.current}/plan`, { replace: true });
    }
  }, [step, navigate]);

  // 첫 목적지의 시간대·국기가 여행 기본값 (목록에 없는 곳이면 기기 시간대)
  const first = destinations[0];
  const timezone = first?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = todayIn();
  const suggestedTitle = t('newTrip.titleDefault', {
    dest: destinations.map((d) => d.name).join('·'),
  });
  const effectiveTitle = title ?? suggestedTitle;
  const effectiveEmoji =
    emoji ?? (first?.countryCode ? flagEmoji(first.countryCode) : DEFAULT_EMOJIS[0]);

  function goTo(next: Step) {
    setParams(next === 1 ? {} : { step: String(next) });
  }

  async function create() {
    if (!range.start || !range.end) return;
    if (!effectiveTitle.trim()) {
      toast(t('newTrip.needTitle'));
      focusField('trip-title');
      return;
    }
    setSaving(true);
    try {
      const trip = await tripRepo.create({
        title: effectiveTitle,
        destinations,
        startDate: range.start,
        endDate: range.end,
        ...(undated ? { undated: true } : {}),
        timezone,
        cover: { emoji: effectiveEmoji, color, ...(mark ? { mark } : {}) },
      });
      toast(t('newTrip.created'));
      createdId.current = trip.id;
      if (step > 1) void navigate(-(step - 1));
      else void navigate(`/trips/${trip.id}/plan`, { replace: true });
    } catch {
      // 저장 실패 (기기 저장 공간 등) — 이름 문제가 아니므로 저장 실패 안내
      setSaving(false);
      toast(t('form.failed'));
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col">
      <TopBar
        title={t('newTrip.title')}
        subtitle={t('newTrip.progress', { step })}
        backTo="/trips"
      />
      {/* 단계 노선 (docs/29 §7.3): 역 3개, 지난 역 채움·지금 역 고리. 글자 "1/3"은 위 부제목에 그대로 */}
      <div aria-hidden="true" className="mx-5 flex items-center">
        {([1, 2, 3] as const).map((n) => (
          <span key={n} className={n > 1 ? 'flex flex-1 items-center' : 'flex items-center'}>
            {n > 1 && (
              <span
                className={`h-1 flex-1 rounded-full transition-colors ${n <= step ? 'bg-primary' : 'bg-line'}`}
              />
            )}
            <span
              className={`grid size-5 shrink-0 place-items-center rounded-full border-[3px] font-mono text-micro leading-none transition-colors ${
                n < step
                  ? 'border-primary bg-primary text-on-primary'
                  : n === step
                    ? 'border-primary bg-surface text-primary shadow-[0_0_0_3px_color-mix(in_srgb,var(--tp-primary)_20%,transparent)]'
                    : 'border-line bg-surface text-fg-muted'
              }`}
            >
              {n}
            </span>
          </span>
        ))}
      </div>

      {step === 1 && (
        <WhereStep
          selected={destinations}
          onChange={setDestinations}
          footer={
            <Button
              size="lg"
              fullWidth
              disabled={destinations.length === 0}
              onClick={() => goTo(2)}
            >
              {t('common.next')}
            </Button>
          }
        />
      )}

      {step === 2 && (
        <StepBody
          title={t('newTrip.whenTitle')}
          footer={
            <div className="flex flex-col gap-2">
              <p className="tabular text-center text-body-2 text-fg-sub" aria-live="polite">
                {range.start && range.end
                  ? `${formatMonthDay(range.start)} – ${formatMonthDay(range.end)} · ${formatTripLength(range.start, range.end)}`
                  : t(range.start ? 'date.pickEnd' : 'date.pickStart')}
              </p>
              <Button
                size="lg"
                fullWidth
                disabled={!range.start || !range.end}
                onClick={() => {
                  setUndated(false);
                  goTo(3);
                }}
              >
                {t('common.next')}
              </Button>
              {/* 실험실 "날짜 미정 여행" (docs/35 B19②): 가고 싶은 곳만 모으는 여행 */}
              {
                <Button
                  variant="ghost"
                  fullWidth
                  onClick={() => {
                    setUndated(true);
                    setRange({ start: UNDATED_DATE, end: UNDATED_DATE });
                    goTo(3);
                  }}
                >
                  {t('undated.later')}
                </Button>
              }
            </div>
          }
        >
          <TripCalendar
            destinations={destinations}
            value={range}
            onChange={setRange}
            today={today}
          />
        </StepBody>
      )}

      {step === 3 && (
        <StepBody
          title={t('newTrip.nameTitle')}
          footer={
            <Button
              size="lg"
              fullWidth
              loading={saving}
              disabled={!range.start || !range.end || destinations.length === 0}
              onClick={() => void create()}
            >
              {t('newTrip.create')}
            </Button>
          }
        >
          <div className="flex flex-col gap-6">
            {/* 실험실 "여권 만료 경고" (docs/35 B2): 날짜를 고른 뒤 */}
            {range.end && !undated && (
              <PassportBanner trip={{ destinations, endDate: range.end }} />
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-fg-sub">{t('newTrip.nameLabel')}</span>
              <input
                id="trip-title"
                value={effectiveTitle}
                maxLength={60}
                onChange={(e) => setTitle(e.target.value)}
                className="h-12 rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary"
              />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-caption font-medium text-fg-sub">
                {t('newTrip.colorLabel')}
              </legend>
              {/* 색은 이모지 위, 원은 작게 (사용자 요청 2026-12-13) — 누르는 칸은 40px 그대로, 그린 원만 28px */}
              <div className="flex flex-wrap gap-1">
                {COVER_COLORS.map((c, i) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={c === color}
                    aria-label={t('newTrip.colorOption', { n: i + 1 })}
                    onClick={() => setColor(c)}
                    className="grid size-10 place-items-center"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-7 place-items-center rounded-full text-white"
                      style={{ background: c }}
                    >
                      {c === color && <Check className="size-4" />}
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-caption font-medium text-fg-sub">
                {t('newTrip.emojiLabel')}
              </legend>
              <EmojiPicker
                countryCodes={destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []))}
                value={effectiveEmoji}
                onChange={setEmoji}
                mark={mark}
                onMark={setMark}
                onColor={setColor}
                destinations={destinations}
                color={color}
              />
            </fieldset>
          </div>
        </StepBody>
      )}
    </div>
  );
}

function StepBody({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <>
      <div className="flex-1 px-5 pt-6 pb-4">
        <h2 className="mb-5 text-display">{title}</h2>
        {children}
      </div>
      <div
        data-bottom-bar=""
        className="sticky bottom-0 z-20 border-t border-line bg-bg px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
      >
        {footer}
      </div>
    </>
  );
}

/** 검색 결과 → 저장할 목적지 */
function toDestination(hit: PlaceHit): Destination {
  return {
    name: hit.ko,
    kind: hit.kind,
    countryCode: hit.countryCode,
    coords: { lat: hit.lat, lng: hit.lng },
    timezone: hit.timezone,
  };
}

const sameDest = (a: Destination, b: Destination) =>
  a.name === b.name && a.countryCode === b.countryCode;

/**
 * ① 어디로: 도시·국가 검색 (한글·영어·별칭·초성). 고른 곳의 국가·좌표·시간대가 저장되어
 * 지도·장소 검색·추천의 기준이 된다. 목록에 없으면 직접 추가.
 */
function WhereStep({
  selected,
  onChange,
  footer,
}: {
  selected: Destination[];
  onChange: (next: Destination[]) => void;
  footer: ReactNode;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const hits = searchPlaces(trimmed);
  const exact = hits.some((h) => h.ko === trimmed || h.en.toLowerCase() === trimmed.toLowerCase());
  const canAddCustom = trimmed.length > 0 && !exact && !selected.some((d) => d.name === trimmed);

  function toggle(dest: Destination) {
    onChange(
      selected.some((d) => sameDest(d, dest))
        ? selected.filter((d) => !sameDest(d, dest))
        : [...selected, dest],
    );
  }

  return (
    <StepBody title={t('newTrip.whereTitle')} footer={footer}>
      <p className="-mt-3 mb-4 text-body-2 text-fg-muted">{t('newTrip.whereHint')}</p>
      <label className="flex h-12 items-center gap-2 rounded-btn bg-bg-subtle px-3 text-fg-muted">
        <Search aria-hidden="true" className="size-[18px]" />
        <input
          id="city-search"
          type="search"
          aria-label={t('newTrip.searchLabel')}
          placeholder={t('newTrip.searchPlaceholder')}
          value={query}
          maxLength={40}
          autoComplete="off"
          onChange={(e) => setQuery(e.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-body-1 text-fg outline-none"
        />
      </label>

      {selected.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          <span className="text-caption font-medium text-fg-sub">{t('newTrip.selected')}</span>
          <div className="flex flex-wrap gap-2">
            {selected.map((d) => (
              <Chip
                key={`${d.name}-${d.countryCode ?? ''}`}
                selected
                aria-label={t('newTrip.remove', { name: d.name })}
                onClick={() => toggle(d)}
                leading={
                  d.countryCode ? (
                    <span aria-hidden="true">{flagEmoji(d.countryCode)}</span>
                  ) : undefined
                }
              >
                {d.name}
                <X aria-hidden="true" className="size-3.5" />
              </Chip>
            ))}
          </div>
          {/* 실험실 cityWiki: 마지막으로 고른 곳 소개 */}
          <CityWiki
            key={selected[selected.length - 1]!.name}
            name={selected[selected.length - 1]!.name}
          />
          {/* 실험실 "가기 좋은 달" (2026-12-22) */}
          <BestMonths
            key={`bm-${selected[selected.length - 1]!.name}`}
            coords={selected[selected.length - 1]!.coords}
          />
        </div>
      )}

      {trimmed ? (
        <ul aria-label={t('newTrip.results')} className="mt-4 flex flex-col divide-y divide-line">
          {hits.map((h) => {
            const dest = toDestination(h);
            const on = selected.some((d) => sameDest(d, dest));
            return (
              <li key={`${h.kind}-${h.ko}-${h.countryCode}`}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    toggle(dest);
                    setQuery('');
                  }}
                  className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
                >
                  <span aria-hidden="true" className="text-[22px] leading-none">
                    {flagEmoji(h.countryCode)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-1">{h.ko}</span>
                    <span className="truncate text-caption text-fg-muted">
                      {h.kind === 'city'
                        ? `${h.en} · ${h.countryKo}`
                        : `${h.en} · ${t('newTrip.wholeCountry')}`}
                    </span>
                  </span>
                  {h.kind === 'country' ? (
                    <Globe aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                  ) : (
                    <MapPin aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                  )}
                  {on && <Check aria-hidden="true" className="size-5 shrink-0 text-primary" />}
                </button>
              </li>
            );
          })}
          {canAddCustom && (
            <li>
              <button
                type="button"
                onClick={() => {
                  toggle({ name: trimmed, kind: 'custom' });
                  setQuery('');
                }}
                className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
              >
                <Plus aria-hidden="true" className="size-5 text-primary" />
                <span className="flex flex-col">
                  <span className="text-body-1">{t('newTrip.addCustom', { name: trimmed })}</span>
                  <span className="text-caption text-fg-muted">{t('newTrip.customHint')}</span>
                </span>
              </button>
            </li>
          )}
        </ul>
      ) : (
        <div className="mt-5 flex flex-col gap-2">
          <span className="text-caption font-medium text-fg-sub">{t('newTrip.popular')}</span>
          <div className="flex flex-wrap gap-2">
            {popularCities().map((c) => {
              const dest: Destination = {
                name: c.ko,
                kind: 'city',
                countryCode: c.countryCode,
                coords: { lat: c.lat, lng: c.lng },
                timezone: c.timezone,
              };
              return (
                <Chip
                  key={c.ko}
                  selected={selected.some((d) => sameDest(d, dest))}
                  onClick={() => toggle(dest)}
                  leading={<span aria-hidden="true">{flagEmoji(c.countryCode)}</span>}
                >
                  {c.ko}
                </Chip>
              );
            })}
          </div>
        </div>
      )}
    </StepBody>
  );
}
