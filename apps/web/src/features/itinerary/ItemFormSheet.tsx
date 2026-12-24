import { findPlace } from '../../data/api/places';
import { useTrip, useTripItems } from '../../data/hooks';
import { itemDocKey } from '../../data/repositories/attachmentRepo';
import { BookingDocs } from '../bookings/BookingDocs';
import { itemDefaultTimes, nextStartAfter, switchTimes } from '../../domain/defaultTimes';
import { plusMinutes, timeInsertIndex } from '../../domain/formTimes';
import { useLab } from '../../data/labsStore';
import { isDomesticTrip } from '../../domain/tripPlace';
import { PlaceAutocomplete } from '../common/PlaceAutocomplete';
import { SavedPick } from '../saved/SavedPick';
import { LodgingPick } from './LodgingPick';
import { FestivalPick } from './FestivalPick';
import { cn } from '../../shared/lib/cn';

const QUICK_TIMES = ['09:00', '12:00', '15:00', '18:00'];
const isNoteKind = (k: ItemKind) => k === 'note';
import { focusField } from '../../shared/lib/reveal';
import { MapLinkField } from './MapLinkField';
import { PlaceHours } from './PlaceHours';
import { OsmHours } from './OsmHours';
import { useSettings } from '../../data/settingsStore';
import {
  COUNTRY_CURRENCY,
  ITEM_KINDS,
  type ItemKind,
  type ItineraryItem,
  type LocalDate,
} from '@trippocket/shared';
import { useRef, useState, type ReactNode } from 'react';
import { Switch } from '../../shared/ui';
import { MemoFx } from './MemoFx';
import { MoneyButtons } from './MoneyButtons';
import { useTranslation } from '../../i18n';
import { itemRepo } from '../../data/repositories/itemRepo';
import {
  BottomSheet,
  Button,
  CancelSaveRow,
  Chip,
  TimeInput,
  snackbar,
  toast,
  useSheetDirty,
} from '../../shared/ui';
import { KIND_ICON } from './itemKinds';

export interface ItemFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  /** 새로 추가할 날짜 (null = 가고 싶은 곳). 편집이면 무시 */
  date: LocalDate | null;
  /** 있으면 편집 */
  item?: ItineraryItem | undefined;
  /** Plan B: 새 일정을 넣을 대안 플랜 (없으면 기본 일정) */
  planId?: string | undefined;
  /** 열 때 이 칸에 커서 — 일정 상세 [주소 넣기] (docs/31 D2) */
  focus?: 'address' | undefined;
}

const inputClass =
  'h-12 w-full rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary';

/** S-11 일정 추가 · 편집: 직접 입력 + 이름 칸 아래 장소 검색·저장한 장소·이날 숙소·지도 링크 */
export function ItemFormSheet({
  open,
  onOpenChange,
  tripId,
  date,
  item,
  planId,
  focus,
}: ItemFormSheetProps) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t(item ? 'form.editTitle' : 'form.addTitle')}
    >
      {/* 열릴 때마다 새 폼 (key로 초기화) */}
      {open && (
        <ItemForm
          key={item?.id ?? 'new'}
          tripId={tripId}
          date={date}
          item={item}
          planId={planId}
          focus={focus}
          onDone={() => onOpenChange(false)}
        />
      )}
    </BottomSheet>
  );
}

function ItemForm({
  tripId,
  date,
  item,
  planId,
  focus,
  onDone,
}: {
  tripId: string;
  date: LocalDate | null;
  item: ItineraryItem | undefined;
  planId?: string | undefined;
  focus?: 'address' | undefined;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? 'place');
  const [title, setTitle] = useState(item?.title ?? '');
  // 새 일정의 종류별 시각 초기값(음식점 12:00 등, 사용자 요청 2026-11-04)은 changeKind에서
  const [startTime, setStartTime] = useState(item?.startTime ?? '');
  // 설정의 시간 입력 간격 (분 → 초)
  const stepMin = useSettings((st) => st.timeStepMin);
  const timeStep = stepMin * 60;
  // 새 일정의 시작 = 그날 일정이 끝난 뒤 (docs/31 C3) — 일정을 불러온 뒤 한 번만, 손대기 전일 때
  const tripItems = useTripItems(tripId);
  const [seeded, setSeeded] = useState(!!item || !date);
  const [endTime, setEndTime] = useState(item?.endTime ?? '');
  const [address, setAddress] = useState(item?.place?.address ?? '');
  // 검색에서 고른 장소 (좌표·제공자 id). 직접 고치면 이름·주소만 바뀐다
  const [picked, setPicked] = useState<PlaceRef | undefined>(item?.place);
  const trip = useTrip(tripId);
  const near = trip?.destinations.find((d) => d.coords)?.coords;
  const [memo, setMemo] = useState(item?.memo ?? '');
  // 메모 옆 금액 버튼 (2026-11-10): 여행 나라(한국 빼고 첫 나라) 돈
  const memoRef = useRef<HTMLTextAreaElement | null>(null);
  const foreign = trip?.destinations.find(
    (d) => d.countryCode && d.countryCode !== 'KR',
  )?.countryCode;
  const tripCurrency = foreign ? COUNTRY_CURRENCY[foreign] : 'KRW';
  const insertMoney = (text: string) => {
    const el = memoRef.current;
    const at = el?.selectionStart ?? memo.length;
    const end = el?.selectionEnd ?? at;
    const before = memo.slice(0, at);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const next = `${before}${pad}${text}${memo.slice(end)}`.slice(0, 2000);
    setMemo(next);
    requestAnimationFrame(() => {
      const pos = before.length + pad.length + text.length;
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };
  const [url, setUrl] = useState(item?.url ?? '');
  // 실험실 "모이는 곳·시각" (docs/27 E2): 여행 모드 카드에 크게
  const meetupOn = useSettings((st) => st.meetup);
  const [meetup, setMeetup] = useState(item?.meetup ?? false);
  const [saving, setSaving] = useState(false);
  // 실험실 5차 (2026-12-24): 시각 맞춰 끼워 넣기 · 계속 추가 · 머무는 시간 칩 · 고친 내용 되돌리기
  const timeInsertOn = useLab('timeInsert');
  const addAnotherOn = useLab('addAnother');
  const stayOn = useLab('stayChips');
  const editUndoOn = useLab('editUndo');
  // 닫기 보호 (docs/31 A1): 처음 연 값과 다르면 닫기 전에 묻는다
  const snapshot = JSON.stringify([
    kind,
    title,
    startTime,
    endTime,
    address,
    memo,
    url,
    picked,
    meetup,
  ]);
  const [initial, setInitial] = useState(snapshot);
  if (!seeded && tripItems) {
    setSeeded(true);
    const start = startTime
      ? ''
      : nextStartAfter(
          tripItems.filter((i) => i.date === date && i.planId === planId),
          stepMin,
        );
    if (start) {
      setStartTime(start);
      // 미리 채운 값은 "바뀐 내용"이 아니다 — 그대로 닫아도 묻지 않게
      setInitial(JSON.stringify([kind, title, start, endTime, address, memo, url, picked, meetup]));
    }
  }
  useSheetDirty(!saving && snapshot !== initial);
  const quickOn = !isNoteKind(kind);
  const afterPrev =
    quickOn && tripItems && date
      ? nextStartAfter(
          tripItems.filter((i) => i.date === date && i.planId === planId && i.id !== item?.id),
          stepMin,
        )
      : '';

  // 새 일정이면 종류에 맞는 시각 초기값 (직접 고친 시각은 그대로)
  const changeKind = (k: ItemKind) => {
    if (!item) {
      const next = switchTimes(
        { start: startTime, end: endTime },
        itemDefaultTimes(kind),
        itemDefaultTimes(k),
      );
      setStartTime(next.start);
      setEndTime(next.end);
    }
    setKind(k);
  };

  // 메모는 이름 없이 내용만 (사용자 요청 2026-10-26) — 이름은 내용 첫 줄로 저장
  const isNote = kind === 'note';
  /** 계속 추가: 날짜·종류는 그대로, 시작은 방금 넣은 일정이 끝난 뒤 */
  function resetForNext() {
    const next = endTime || (startTime ? plusMinutes(startTime, 60) : '');
    setTitle('');
    setAddress('');
    setPicked(undefined);
    setMemo('');
    setUrl('');
    setMeetup(false);
    setStartTime(next);
    setEndTime('');
    setInitial(JSON.stringify([kind, '', next, '', '', '', '', undefined, false]));
    setSaving(false);
    focusField(isNoteKind(kind) ? 'item-memo' : 'item-title');
  }

  async function submit(more = false) {
    if (isNote && !memo.trim()) {
      toast(t('form.needMemo'));
      focusField('item-memo');
      return;
    }
    if (!isNote && !title.trim()) {
      toast(t('form.needName'));
      focusField('item-title');
      return;
    }
    const name = isNote ? (memo.trim().split('\n')[0] ?? '').slice(0, 100) : title;
    const link = url.trim();
    if (link && !/^https?:\/\//i.test(link)) {
      toast(t('form.invalidUrl'));
      focusField('item-url');
      return;
    }
    // 빈 값은 필드를 아예 빼서 저장 (exactOptionalPropertyTypes)
    const optional = {
      ...(startTime ? { startTime } : {}),
      ...(endTime ? { endTime } : {}),
      ...(memo.trim() ? { memo: memo.trim() } : {}),
      ...(link ? { url: link } : {}),
    };
    const place = withAddress(picked, address.trim());
    setSaving(true);
    try {
      if (item) {
        // 비운 값은 undefined로 넘겨 저장소에서 지운다
        const before = item;
        await itemRepo.update(item.id, {
          kind,
          title: name,
          startTime: optional.startTime,
          endTime: optional.endTime,
          memo: optional.memo,
          url: optional.url,
          place,
          // 실험실을 끈 기기에서 고쳐도 표시는 그대로
          ...(meetupOn ? { meetup: meetup || undefined } : {}),
        });
        if (editUndoOn)
          snackbar(t('form.saved'), {
            label: t('common.undo'),
            onAction: () =>
              void itemRepo
                .update(before.id, {
                  kind: before.kind,
                  title: before.title,
                  startTime: before.startTime,
                  endTime: before.endTime,
                  memo: before.memo,
                  url: before.url,
                  place: before.place,
                  ...(meetupOn ? { meetup: before.meetup } : {}),
                })
                .then(() => toast(t('lab5.editUndone'))),
          });
        else toast(t('form.saved'));
      } else {
        // 시각 순서 자리 (같은 날 다른 플랜·시각 없는 일정은 그대로)
        const at =
          timeInsertOn && date && startTime && tripItems
            ? timeInsertIndex(
                tripItems.filter((i) => i.date === date),
                startTime,
                planId,
              )
            : undefined;
        await itemRepo.create(
          {
            tripId,
            date,
            kind,
            title: name,
            ...optional,
            ...(place ? { place } : {}),
            ...(planId && date ? { planId } : {}),
            ...(meetupOn && meetup ? { meetup: true } : {}),
          },
          at,
        );
        toast(t('form.added'));
        if (more) return resetForNext();
      }
      onDone();
    } catch {
      toast(t('form.failed'));
      setSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset>
        <legend className="mb-2 text-caption font-medium text-fg-sub">{t('form.kind')}</legend>
        <div className="flex flex-wrap gap-2">
          {ITEM_KINDS.map((k) => {
            const Icon = KIND_ICON[k];
            return (
              <Chip
                key={k}
                selected={k === kind}
                onClick={() => changeKind(k)}
                leading={<Icon aria-hidden="true" className="size-4" />}
              >
                {t(`kind.${k}`)}
              </Chip>
            );
          })}
        </div>
      </fieldset>

      {!isNote && (
        <>
          {/* 새 일정이면 이 여행 나라에 저장해 둔 장소에서 고르기 */}
          {!item && trip && (
            <SavedPick
              countries={trip.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []))}
              onPick={(p) => {
                changeKind(p.kind);
                setTitle(p.name);
                setAddress(p.address ?? '');
                setPicked({
                  name: p.name,
                  ...(p.address ? { address: p.address } : {}),
                  ...(p.coords ? { coords: p.coords } : {}),
                  ...(p.coordsSource ? { coordsSource: p.coordsSource } : {}),
                  ...(p.coordsFetchedAt ? { coordsFetchedAt: p.coordsFetchedAt } : {}),
                  ...(p.googlePlaceId ? { googlePlaceId: p.googlePlaceId } : {}),
                  ...(p.naverPlaceUrl ? { naverPlaceUrl: p.naverPlaceUrl } : {}),
                });
              }}
              beside={
                date && (
                  <LodgingPick
                    tripId={tripId}
                    date={date}
                    onPick={(b) => {
                      changeKind('lodging');
                      setTitle(b.title);
                      setAddress(b.details?.address ?? '');
                      // 예약에 좌표가 있으면 예약에서 일정 만들 때처럼 (bookingPlan)
                      const own: PlaceRef = {
                        name: b.title,
                        ...(b.details?.address ? { address: b.details.address } : {}),
                        ...(b.start.coords
                          ? { coords: b.start.coords, coordsSource: 'user' as const }
                          : {}),
                      };
                      setPicked(own);
                      if (b.start.coords || !navigator.onLine) return;
                      // 이름만 쳐서 만든 예약은 좌표가 없다 → 한 번 찾아 채운다 (지도 핀·이동 거리)
                      const scope = trip && !isDomesticTrip(trip) ? 'overseas' : 'domestic';
                      void findPlace(b.title, b.details?.address, scope, near)
                        .catch(() => null)
                        .then((p) => {
                          if (!p?.coords) return;
                          const coords = p.coords;
                          // 그새 다른 장소를 골랐으면 덮지 않는다
                          setPicked((cur) =>
                            cur && cur.name === own.name && !cur.coords
                              ? {
                                  ...own,
                                  coords,
                                  coordsSource: p.source,
                                  ...(p.source === 'google'
                                    ? {
                                        googlePlaceId: p.id,
                                        coordsFetchedAt: new Date().toISOString(),
                                      }
                                    : {}),
                                }
                              : cur,
                          );
                        });
                    }}
                  />
                )
              }
              festival={
                // 가고 싶은 곳(날짜 없음)도 — 여행 기간 전체 행사 (2026-12-17 사용자 요청)
                <FestivalPick
                  trip={trip}
                  date={date}
                  onPick={(e) => {
                    changeKind('activity');
                    setTitle(e.title);
                    setAddress(e.address ?? '');
                    setPicked(
                      e.address || e.coords
                        ? {
                            name: e.title,
                            ...(e.address ? { address: e.address } : {}),
                            ...(e.coords
                              ? { coords: e.coords, coordsSource: 'user' as const }
                              : {}),
                          }
                        : undefined,
                    );
                    setMemo((m) => (m ? `${m}\n${e.memo}` : e.memo).slice(0, 2000));
                    if (e.url) setUrl(e.url);
                  }}
                />
              }
            />
          )}
          <Field label={t('form.name')}>
            <input
              id="item-title"
              value={title}
              maxLength={100}
              placeholder={t('form.namePlaceholder')}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </Field>
          <PlaceAutocomplete
            query={title}
            domestic={trip ? isDomesticTrip(trip) : true}
            near={near}
            onPick={(p) => {
              setTitle(p.name);
              setAddress(p.address);
              setPicked({
                name: p.name,
                ...(p.address ? { address: p.address } : {}),
                ...(p.coords ? { coords: p.coords, coordsSource: p.source } : {}),
                ...(p.source === 'google'
                  ? { googlePlaceId: p.id, coordsFetchedAt: new Date().toISOString() }
                  : {}),
                ...(p.url && p.source !== 'google' ? { externalUrl: p.url } : {}),
              });
            }}
          />
          {/* 실험실 "지도 링크로 장소" (2026-11-13) */}
          <MapLinkField
            onFound={(p) => {
              const name = title.trim() || p.name || '';
              if (!title.trim() && p.name) setTitle(p.name);
              setPicked({ name, coords: { lat: p.lat, lng: p.lng }, coordsSource: 'user' });
            }}
          />
          {picked?.googlePlaceId && (
            <PlaceHours
              googlePlaceId={picked.googlePlaceId}
              name={picked.name}
              date={date}
              time={startTime}
            />
          )}
          {/* 영업시간 OSM으로도 (2026-12-11, 늘 켜짐): Google 좌표는 OSM에 보내지 않는다 (ADR-0007) */}
          {picked?.coords && !picked.googlePlaceId && picked.coordsSource !== 'google' && (
            <OsmHours
              key={`${picked.coords.lat},${picked.coords.lng}`}
              coords={picked.coords}
              name={picked.name || title}
              date={date}
              time={startTime}
            />
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('form.start')}>
          <TimeInput id="item-start" step={timeStep} value={startTime} onChange={setStartTime} />
        </Field>
        <Field label={t('form.end')}>
          <TimeInput id="item-end" step={timeStep} value={endTime} onChange={setEndTime} />
        </Field>
      </div>
      {/* 실험실 "빠른 시각 고르기" (2026-12-14): 누르면 시작 시각, 끝 시각이 앞서면 비움 */}
      {quickOn && (
        <div
          role="group"
          aria-label={t('labPrep.quickTimes')}
          className="-mt-1 flex flex-wrap gap-2"
        >
          {[
            ...(afterPrev ? [{ v: afterPrev, label: t('labPrep.quickAfterPrev') }] : []),
            ...QUICK_TIMES.map((v) => ({ v, label: v })),
          ].map((q) => (
            <button
              key={q.label}
              type="button"
              aria-pressed={startTime === q.v}
              onClick={() => {
                setStartTime(q.v);
                if (endTime && endTime <= q.v) setEndTime('');
              }}
              className={cn(
                'tabular h-9 rounded-full border px-3 text-caption font-medium',
                startTime === q.v
                  ? 'border-primary bg-primary-weak text-primary'
                  : 'border-line text-fg-sub',
              )}
            >
              {q.label}
            </button>
          ))}
        </div>
      )}

      {/* 실험실 "머무는 시간 칩": 시작에서 +30분·+1시간·+2시간을 끝 시각으로 */}
      {stayOn && quickOn && (
        <div role="group" aria-label={t('lab5.stay')} className="-mt-1 flex flex-wrap gap-2">
          {([30, 60, 120] as const).map((m) => {
            const v = startTime ? plusMinutes(startTime, m) : '';
            return (
              <button
                key={m}
                type="button"
                disabled={!startTime}
                aria-pressed={!!v && endTime === v}
                onClick={() => setEndTime(v)}
                className={cn(
                  'tabular h-9 rounded-full border px-3 text-caption font-medium disabled:bg-bg-subtle disabled:text-fg-muted',
                  v && endTime === v
                    ? 'border-primary bg-primary-weak text-primary'
                    : 'border-line text-fg-sub',
                )}
              >
                {t(`lab5.stay${m}`)}
              </button>
            );
          })}
        </div>
      )}

      {meetupOn && !isNote && date && (
        <div className="flex items-center justify-between gap-3 rounded-card bg-bg-subtle px-3 py-2.5">
          <span className="flex flex-col">
            <span className="text-body-2 font-medium">{t('form.meetup')}</span>
            <span className="text-caption text-fg-muted">{t('form.meetupDesc')}</span>
          </span>
          <Switch label={t('form.meetup')} checked={meetup} onCheckedChange={setMeetup} />
        </div>
      )}

      {!isNote && (
        <Field label={t('form.address')}>
          <input
            id="item-address"
            // 사용자가 [주소 넣기]를 눌러 연 경우에만
            autoFocus={focus === 'address'}
            value={address}
            maxLength={200}
            placeholder={t('form.addressPlaceholder')}
            onChange={(e) => setAddress(e.target.value)}
            className={inputClass}
          />
        </Field>
      )}

      {/* 메모 옆 [원][달러][여행 나라 돈] — 넣은 금액의 환전 가격은 아래에 그때 환율로 (저장 안 함) */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="item-memo" className="text-caption font-medium text-fg-sub">
            {t('form.memo')}
          </label>
          <MoneyButtons tripCurrency={tripCurrency} onInsert={insertMoney} />
        </div>
        <textarea
          id="item-memo"
          ref={memoRef}
          value={memo}
          maxLength={2000}
          rows={isNote ? 5 : 3}
          onChange={(e) => setMemo(e.target.value)}
          className={`${inputClass} h-auto py-2`}
        />
        <MemoFx memo={memo} countryCode={foreign} />
      </div>
      {/* 메모에 사진·문서 붙이기 (사용자 요청 2026-12-03) — 예약 문서와 같은 방식, 새 일정은 저장한 뒤 */}
      {item ? (
        <BookingDocs
          trip={trip ?? undefined}
          ownerKey={itemDocKey(item.id)}
          title={t('docs.itemTitle')}
          canEdit={!!trip}
        />
      ) : (
        <p className="-mt-3 text-caption text-fg-muted">{t('docs.itemAfterSave')}</p>
      )}

      <Field label={t('form.url')}>
        <input
          id="item-url"
          type="url"
          inputMode="url"
          value={url}
          placeholder="https://"
          onChange={(e) => setUrl(e.target.value)}
          className={inputClass}
        />
      </Field>

      {/* 실험실 "계속 추가": 새 일정만 */}
      {addAnotherOn && !item && (
        <Button
          type="button"
          variant="secondary"
          fullWidth
          disabled={saving}
          onClick={() => void submit(true)}
        >
          {t('lab5.addAnother')}
        </Button>
      )}
      {/* 저장하지 않고 나가기 — 왼쪽 1/5 [취소] (사용자 요청 2026-11-02) */}
      <CancelSaveRow docked onCancel={onDone}>
        <Button type="submit" size="lg" fullWidth loading={saving}>
          {t(item ? 'form.save' : 'form.add')}
        </Button>
      </CancelSaveRow>
    </form>
  );
}

type PlaceRef = NonNullable<ItineraryItem['place']>;

/** 기존 장소 정보(좌표 등)는 유지하고 주소만 바꾼다. 남는 게 없으면 undefined */
function withAddress(place: PlaceRef | undefined, address: string): PlaceRef | undefined {
  const { address: _old, ...rest } = place ?? {};
  const next: PlaceRef = address ? { ...rest, address } : rest;
  return Object.keys(next).length > 0 ? next : undefined;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption font-medium text-fg-sub">{label}</span>
      {children}
    </label>
  );
}
