import { allCities, diffDays, todayIn, type ItineraryItem, type Trip } from '@trippocket/shared';
import { CalendarRange, Check, CopyPlus, LogOut, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { useBeforeUnload, useBlocker, useNavigate, useParams } from 'react-router';
import { useAuth } from '../../data/authStore';
import { useTripRole } from '../../data/tripRoles';
import { planReflow, type ReflowMode } from '../../domain/schedule';
import { useTrip, useTripItems } from '../../data/hooks';
import { changedFields } from '../../domain/changedFields';
import { updateTripWithReflow } from '../../data/services/tripService';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { COVER_COLORS, DEFAULT_EMOJIS } from '../../shared/lib/coverColors';
import { EmojiPicker } from './EmojiPicker';
import { focusField } from '../../shared/lib/reveal';
import { formatPeriod, formatTripLength } from '../../shared/lib/dateFormat';
import type { DateRange } from '../../shared/lib/dateRange';
import {
  BottomSheet,
  Button,
  CancelSaveRow,
  confirmAction,
  RollingSlot,
  SegmentedControl,
  TopBar,
  toast,
} from '../../shared/ui';
import { leaveTrip } from './leaveTrip';
import { deleteTripWithUndo } from './tripActions';
import { TripCalendar } from './TripCalendar';

const CloneTripSheet = lazy(async () => ({
  default: (await import('./CloneTripSheet')).CloneTripSheet,
}));

/** S-19 여행 설정 */
export function TripSettingsPage() {
  const { tripId = '' } = useParams();
  const trip = useTrip(tripId);
  const items = useTripItems(tripId);
  if (!trip || !items) return null;
  return <TripSettingsForm key={trip.id} trip={trip} items={items} />;
}

const inputClass =
  'h-12 w-full rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary';

function TripSettingsForm({ trip, items }: { trip: Trip; items: ItineraryItem[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // 화면을 연 순간의 여행 — 이것과 달라진 칸만 저장한다 (연 사이 다른 기기에서 바뀐 것을 지킨다)
  const [first] = useState(() => ({
    title: trip.title,
    timezone: trip.timezone,
    emoji: trip.cover.emoji ?? DEFAULT_EMOJIS[0],
    color: trip.cover.color ?? COVER_COLORS[0],
    mark: trip.cover.mark,
    start: trip.undated ? null : trip.startDate,
    end: trip.undated ? null : trip.endDate,
  }));
  const [title, setTitle] = useState(trip.title);
  const [emoji, setEmoji] = useState(trip.cover.emoji ?? DEFAULT_EMOJIS[0]);
  const [color, setColor] = useState(trip.cover.color ?? COVER_COLORS[0]);
  const [mark, setMark] = useState(trip.cover.mark);
  const [timezone, setTimezone] = useState(trip.timezone);
  // 날짜 미정 여행은 달력을 비워 둔다 — 날짜를 고르면 "날짜 미정"이 풀린다 (docs/35 B19②)
  const [range, setRange] = useState<DateRange>(
    trip.undated ? { start: null, end: null } : { start: trip.startDate, end: trip.endDate },
  );
  const [draft, setDraft] = useState<DateRange>(range);
  const [mode, setMode] = useState<ReflowMode>('keepDayNumber');
  const [saving, setSaving] = useState(false);
  const [cloneOpen, setCloneOpen] = useState(false);
  const [periodOpen, setPeriodOpen] = useRouteSheet('trip-period');

  const periodTouched = range.start !== first.start || range.end !== first.end;
  const start = (periodTouched && range.start) || trip.startDate;
  const end = (periodTouched && range.end) || trip.endDate;
  const startChanged = start !== trip.startDate;
  // 저장하지 않고 나가려 하면 묻는다 (2026-12-30). 같은 화면의 달력 시트 열고 닫기는 제외
  const touched =
    periodTouched ||
    Object.keys(changedFields({ title, timezone, emoji, color, mark }, first)).length > 0;
  const canLeave = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !canLeave.current && touched && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((e) => {
    if (touched) e.preventDefault();
  });
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirmAction({
      title: t('confirm.discardTitle'),
      message: t('confirm.discardBody'),
      ok: t('confirm.discard'),
      cancel: t('confirm.keepEditing'),
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps -- 막힌 순간 한 번만
  const role = useTripRole(trip.id);
  const myId = useAuth((s) => s.me?.id);
  const plan = planReflow(items, trip.startDate, start, end, startChanged ? mode : 'keepDate');
  const today = todayIn();
  // 지난 여행도 고칠 수 있게 달력은 여행 시작 달과 오늘 중 이른 달부터
  const calendarFrom = !trip.undated && trip.startDate < today ? trip.startDate : today;

  // 시간대 → 도시 이름 (시간대마다 도시 목록 전체를 다시 훑지 않게 한 번만 묶는다)
  const cityNamesByTz = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of allCities()) {
      const names = map.get(c.timezone);
      if (names) names.push(c.ko);
      else map.set(c.timezone, [c.ko]);
    }
    return map;
  }, []);
  const timezones = [...new Set([trip.timezone, ...cityNamesByTz.keys()])];
  const tzLabel = (tz: string) => {
    const names = cityNamesByTz.get(tz) ?? [];
    return names.length ? `${names.slice(0, 3).join('·')} (${tz})` : tz;
  };

  async function save() {
    if (!title.trim()) {
      toast(t('newTrip.needTitle'));
      focusField('trip-title');
      return;
    }
    setSaving(true);
    try {
      const cover = changedFields({ emoji, color, mark }, first);
      await updateTripWithReflow(
        trip.id,
        {
          ...changedFields({ title, timezone }, first),
          ...(periodTouched
            ? {
                startDate: start,
                endDate: end,
                undated: trip.undated && start === trip.startDate ? true : undefined,
              }
            : {}),
          ...(Object.keys(cover).length ? { cover: { ...trip.cover, ...cover } } : {}),
        },
        plan.moves,
        startChanged && mode === 'keepDayNumber' ? diffDays(trip.startDate, start) : 0,
      );
      canLeave.current = true;
      toast(t('form.saved'));
      void navigate(-1);
    } catch {
      setSaving(false);
      toast(t('form.failed'));
    }
  }

  async function remove() {
    if (!(await deleteTripWithUndo(trip))) return;
    canLeave.current = true;
    void navigate('/trips', { replace: true });
  }

  async function leave() {
    if (!myId) return toast(t('share.leaveFailed'));
    await leaveTrip(trip, myId, () => {
      canLeave.current = true;
      void navigate('/trips', { replace: true });
    });
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[560px] flex-col">
      <TopBar title={t('tripSettings.title')} backTo={`/trips/${trip.id}/plan`} />
      <div className="flex flex-1 flex-col gap-6 px-5 pt-2 pb-6">
        <Field label={t('newTrip.nameLabel')}>
          <input
            id="trip-title"
            value={title}
            maxLength={60}
            onChange={(e) => setTitle(e.target.value)}
            className={inputClass}
          />
        </Field>

        <section className="flex flex-col gap-2">
          <h2 className="text-caption font-medium text-fg-sub">{t('tripSettings.period')}</h2>
          <button
            type="button"
            onClick={() => {
              setDraft(range);
              setPeriodOpen(true);
            }}
            className="flex h-12 items-center gap-3 rounded-btn border border-line bg-bg-subtle px-3 text-left"
          >
            <CalendarRange aria-hidden="true" className="size-5 text-fg-sub" />
            {/* 날짜 ↔ 3박 4일 전광판: 좁은 화면에서 두 줄로 넘어가지 않게 (사용자 요청 2026-11-23) */}
            <RollingSlot
              reserve
              align="start"
              className="tabular min-w-0 flex-1 text-body-1 whitespace-nowrap"
              items={[
                <span key="period">{formatPeriod(start, end)}</span>,
                <span key="length">{formatTripLength(start, end)}</span>,
              ]}
            />
            <span className="text-caption font-medium text-primary">
              {t('tripSettings.change')}
            </span>
          </button>

          {startChanged && items.some((i) => i.date !== null) && (
            <SegmentedControl
              label={t('tripSettings.reflowMode')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'keepDayNumber', label: t('tripSettings.keepDayNumber') },
                { value: 'keepDate', label: t('tripSettings.keepDate') },
              ]}
            />
          )}
          {range.start &&
            range.end &&
            (range.start !== trip.startDate || range.end !== trip.endDate) && (
              <p
                role="status"
                className="rounded-btn bg-primary-weak px-3 py-2 text-caption text-fg-sub"
              >
                {plan.moves.length === 0
                  ? t('tripSettings.previewNone')
                  : [
                      plan.shifted > 0 && t('tripSettings.previewShift', { n: plan.shifted }),
                      plan.toWishlist > 0 && t('tripSettings.previewWish', { n: plan.toWishlist }),
                    ]
                      .filter(Boolean)
                      .join(' ')}
              </p>
            )}
        </section>

        <Field label={t('tripSettings.timezone')}>
          <select
            id="trip-timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className={inputClass}
          >
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tzLabel(tz)}
              </option>
            ))}
          </select>
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-caption font-medium text-fg-sub">
            {t('newTrip.emojiLabel')}
          </legend>
          <EmojiPicker
            countryCodes={trip.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []))}
            value={emoji}
            onChange={setEmoji}
            mark={mark}
            onMark={setMark}
            onColor={setColor}
            destinations={trip.destinations}
            color={color}
          />
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-caption font-medium text-fg-sub">
            {t('newTrip.colorLabel')}
          </legend>
          <div className="flex flex-wrap gap-3">
            {COVER_COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === color}
                aria-label={t('newTrip.colorOption', { n: i + 1 })}
                onClick={() => setColor(c)}
                className="grid size-10 place-items-center rounded-full text-white"
                style={{ background: c }}
              >
                {c === color && <Check aria-hidden="true" className="size-5" />}
              </button>
            ))}
          </div>
        </fieldset>

        {/* 여행 복제·삭제 (2026-12-15 사용자 요청: 여행 메뉴에서 옮김) */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            leading={<CopyPlus aria-hidden="true" className="size-4" />}
            onClick={() => setCloneOpen(true)}
          >
            {t('cloneTrip.menu')}
          </Button>
          {/* 여행 삭제는 주인만 — 일행이 지우면 서버가 거부해 되살아난다 (2026-12-30) */}
          {role && role !== 'owner' ? (
            <Button
              variant="dangerSoft"
              leading={<LogOut aria-hidden="true" className="size-4" />}
              onClick={() => void leave()}
            >
              {t('share.leave')}
            </Button>
          ) : (
            <Button
              variant="dangerSoft"
              leading={<Trash2 aria-hidden="true" className="size-4" />}
              onClick={() => void remove()}
            >
              {t('trips.delete')}
            </Button>
          )}
        </div>
        {cloneOpen && (
          <Suspense fallback={null}>
            <CloneTripSheet trip={trip} open onOpenChange={setCloneOpen} />
          </Suspense>
        )}
      </div>

      <div
        data-bottom-bar=""
        className="sticky bottom-0 z-20 border-t border-line bg-bg px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
      >
        {/* 저장하지 않고 나가기 (사용자 요청 2026-11-02) */}
        <CancelSaveRow onCancel={() => void navigate(`/trips/${trip.id}/plan`, { replace: true })}>
          <Button size="lg" fullWidth loading={saving} onClick={() => void save()}>
            {t('form.save')}
          </Button>
        </CancelSaveRow>
      </div>

      <BottomSheet
        open={periodOpen}
        onOpenChange={setPeriodOpen}
        title={t('tripSettings.period')}
        footer={
          <Button
            size="lg"
            fullWidth
            disabled={!draft.start || !draft.end}
            onClick={() => {
              setRange(draft);
              setPeriodOpen(false);
            }}
          >
            {t('date.done')}
          </Button>
        }
      >
        <TripCalendar
          destinations={trip.destinations}
          value={draft}
          onChange={setDraft}
          today={today}
          from={calendarFrom}
          excludeTripId={trip.id}
        />
      </BottomSheet>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption font-medium text-fg-sub">{label}</span>
      {children}
    </label>
  );
}
