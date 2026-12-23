import { useLongPressCopy } from '../common/useLongPressCopy';
import { NearPicks } from './NearPicks';
import { ReservedCheck } from './ReservedCheck';
import { useTrip, useTripItems } from '../../data/hooks';
import { wishesNear } from '../../domain/nearPicks';
import { isAttachableStop } from '../../domain/bookingAttach';
import { ItemBookingLink } from './ItemBookingLink';
import { useTimeText } from '../common/useTimeText';
import type { Visit } from '../../domain/visit';
import type { Booking, ItineraryItem } from '@trippocket/shared';
import {
  ArrowDown,
  ArrowUp,
  CalendarArrowUp,
  CalendarCheck,
  CarTaxiFront,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MapPinned,
  Navigation,
  Pencil,
  SquarePen,
  Trash2,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { isReviewKind, COUNTRY_CURRENCY } from '@trippocket/shared';
import { ItemReviews } from '../reviews/ItemReviews';
import { useItemReviews } from '../reviews/useItemReviews';

const ReviewSheet = lazy(() =>
  import('../reviews/ReviewSheet').then((m) => ({ default: m.ReviewSheet })),
);
import { useTranslation } from '../../i18n';
import { placeLink, openMapLink, type MapApp } from '../../shared/lib/directions';
import { BottomSheet, Button, SegmentedControl, Switch, TimeInput, toast } from '../../shared/ui';
import { copyText } from '../../shared/lib/clipboard';
import { FlightTicket, LodgingBody, TrainTicket } from '../bookings/BookingCard';
import { DirectionsPanel } from '../common/DirectionsPanel';
import { BookingDocs } from '../bookings/BookingDocs';
import { itemDocKey } from '../../data/repositories/attachmentRepo';
import { TaxiCard } from '../phrases/TaxiCard';
import { KIND_ICON, TRANSFER_ICON } from './itemKinds';
import { MemoFx } from './MemoFx';
import { ClosedDayNote } from './ClosedDayNote';
import { ItemPhotos } from '../photos/ItemPhotos';
import { itemRepo } from '../../data/repositories/itemRepo';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { ReserveSheet } from './ReserveSheet';
import { AltitudeNote } from './AltitudeNote';

export interface ItemDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ItineraryItem | undefined;
  /** "N일차 · 10.25 (토)" 또는 "가고 싶은 곳" */
  dayLabel: string;
  /** 여행 중일 때만 "다녀왔어요" 표시 */
  showDone: boolean;
  /** 지도에서 보기에 쓸 앱 (국내=네이버, 해외=구글) */
  mapApp: MapApp;
  onDirections: () => void;
  /** focus: 편집 시트를 열 때 커서를 둘 칸 (주소 없음 → [주소 넣기], docs/31 D2) */
  onEdit: (focus?: 'address') => void;
  onMoveDay: () => void;
  onDelete: () => void;
  onToggleDone: (done: boolean) => void;
  /** 지난 일정이면 방문 기록을 고칠 수 있다 (방문·미방문·기록 없음, 사용자 요청 2026-10-27) */
  onVisit?: ((visit: Visit | null) => void) | undefined;
  /** 같은 날 안에서의 위치 (1부터) */
  position: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  /** 실험실 "상세 이전·다음" (2026-12-22): 시트를 닫지 않고 같은 날 앞뒤 일정으로 */
  onStep?: ((dir: -1 | 1) => void) | undefined;
  /** 앞뒤 일정 이름 — 이전·다음 버튼 옆 괄호 안 (2026-12-23 사용자 요청) */
  prevTitle?: string | undefined;
  nextTitle?: string | undefined;
  /** 보기 전용 여행: 편집·순서·다녀왔어요·옮기기·삭제를 숨김 */
  readOnly?: boolean;
  /** 이 일정과 연결된 예약 (항공·숙소·음식점 등, domain/lodging bookingForItem) */
  booking?: Booking | undefined;
  onOpenBooking?: () => void;
  /** 방문 시간 빠른 입력 ("" = 지움) */
  onVisitTime?: (time: string) => void;
  /** 후기 (docs/17): 여행 id, 다녀온 날인지, 장소 연결 검색용 국내 여부·근처 */
  tripId?: string;
  visited?: boolean;
  domestic?: boolean;
  near?: { lat: number; lng: number } | undefined;
  /** 여행지 나라 (해외면 택시 카드) */
  countryCode?: string | undefined;
}

/** S-12 일정 상세 */
export function ItemDetailSheet({
  open,
  onOpenChange,
  item,
  dayLabel,
  showDone,
  mapApp,
  onDirections,
  onEdit,
  onMoveDay,
  onDelete,
  onToggleDone,
  onVisit,
  position,
  total,
  onMoveUp,
  onMoveDown,
  onStep,
  prevTitle,
  nextTitle,
  readOnly = false,
  booking,
  onOpenBooking,
  onVisitTime,
  tripId,
  visited = false,
  domestic = true,
  near,
  countryCode,
}: ItemDetailSheetProps) {
  const { t } = useTranslation();
  const docTrip = useTrip(tripId);
  const tripItems = useTripItems(open ? tripId : undefined);
  // 후기: 숙소·맛집·카페·쇼핑·관광·액티비티만, 보기 전용 공유는 못 씀 (사용자 결정 2026-10-25)
  const reviewKind = item && isReviewKind(item.kind) ? item.kind : null;
  const canReview = !!reviewKind && !!tripId && !readOnly;
  const [reviewOpen, setReviewOpen] = useState(false);
  // 택시 기사에게 보여 주기 (해외 장소만, docs/20 G4)
  const [taxiOpen, setTaxiOpen] = useState(false);
  // 실험실 "음식점 예약 앱" (2026-12-04): 국내 음식점 예약·검색으로 넣은 맛집만
  const [reserveOpen, setReserveOpen] = useState(false);
  const [reviewVersion, setReviewVersion] = useState(0);
  const { data: reviews, settled } = useItemReviews(
    tripId ?? '',
    item,
    open && !!reviewKind && !!tripId,
    reviewVersion,
  );
  // 후기가 늦게 와서 열린 시트 크기가 바뀌지 않게: 후기를 받은 뒤(또는 최대 1초 뒤)에 연다.
  // 한 번 열린 뒤에는 이전·다음으로 넘겨도 닫지 않는다 (2026-12-23 사용자 요청)
  const [shown, setShown] = useState(false);
  if (!open && shown) setShown(false);
  if (open && settled && !shown) setShown(true);
  useEffect(() => {
    if (!open || shown) return;
    const id = window.setTimeout(() => setShown(true), 1000);
    return () => window.clearTimeout(id);
  }, [open, shown]);
  const mine = reviews?.mine ?? null;
  const address = item?.place?.address;
  // 주소 꾹 눌러 복사 (2026-11-25, 일정 줄과 같게)
  const holdAddress = useLongPressCopy(address, t('detail.addressCopied'));
  // 종류별 맞춤 (docs/16 D1): 이동·메모는 주소가 없으면 주소·지도 관련을 숨긴다
  const isMove = item?.kind === 'transport';
  const isNote = item?.kind === 'note';
  const placeLike = !isNote && !(isMove && !address && !item?.place?.coords);
  const hasPlace = !!address || !!item?.place?.coords;
  // 숙소: 이동 방법·지도 앱을 시트 안에 바로 (사용자 요청 2026-10-26)
  const inlineDirections = item?.kind === 'lodging';
  const reserveBooking = booking?.kind === 'restaurant' ? booking : undefined;
  const canReserve =
    domestic &&
    (!!reserveBooking || (item?.kind === 'food' && (!!address || !!item.place?.coords)));

  const Icon = item ? (booking?.kind === 'transfer' ? TRANSFER_ICON : KIND_ICON[item.kind]) : null;
  const { time: fmt } = useTimeText();
  const time = item?.startTime
    ? `${fmt(item.startTime)}${item.endTime ? ` – ${fmt(item.endTime)}` : ''}`
    : null;
  const dest = item ? { name: item.title, address, coords: item.place?.coords } : null;

  return (
    <BottomSheet
      open={open && shown}
      onOpenChange={onOpenChange}
      title={isNote ? t('kind.note') : (item?.title ?? '')}
      description={dayLabel}
      autoFocusInput={false}
      headerTop={
        // 실험실 "상세 이전·다음": 시트 맨 위, 버튼 옆 괄호에 앞뒤 일정 이름 (2026-12-23 사용자 요청)
        item && onStep && total > 1 ? (
          <div className="flex items-center justify-between gap-2 pb-1">
            <button
              type="button"
              disabled={position <= 1}
              onClick={() => onStep(-1)}
              aria-label={
                prevTitle ? `${t('detailStep.prev')} (${prevTitle})` : t('detailStep.prev')
              }
              className="flex min-h-9 min-w-0 items-center gap-1 rounded-btn px-2 text-body-2 font-medium text-fg-sub active:bg-bg-subtle disabled:opacity-40"
            >
              <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
              <span className="shrink-0">{t('detailStep.prev')}</span>
              {position > 1 && prevTitle && (
                <span className="truncate text-caption font-normal text-fg-muted">
                  ({prevTitle})
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={position >= total}
              onClick={() => onStep(1)}
              aria-label={
                nextTitle ? `${t('detailStep.next')} (${nextTitle})` : t('detailStep.next')
              }
              className="flex min-h-9 min-w-0 items-center justify-end gap-1 rounded-btn px-2 text-body-2 font-medium text-fg-sub active:bg-bg-subtle disabled:opacity-40"
            >
              <span className="shrink-0">{t('detailStep.next')}</span>
              {position < total && nextTitle && (
                <span className="truncate text-caption font-normal text-fg-muted">
                  ({nextTitle})
                </span>
              )}
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            </button>
          </div>
        ) : undefined
      }
      headerAside={
        item && canReview ? (
          /* 이름 오른쪽: 후기 입력만 (docs/20 U1) */
          <Button
            size="sm"
            variant={mine ? 'ghost' : 'secondary'}
            leading={<SquarePen aria-hidden="true" className="size-4" />}
            onClick={() => (visited ? setReviewOpen(true) : toast(t('review.notVisited')))}
          >
            {mine ? t('review.mine') : t('review.write')}
          </Button>
        ) : undefined
      }
    >
      {item && Icon && dest && (
        <div className="flex flex-col gap-5">
          {/* 첫 줄: 종류 · 방문 시간 (바로 고치기) */}
          <div className="tabular flex flex-wrap items-center gap-x-3 gap-y-2 text-body-2 text-fg-sub">
            <span className="flex items-center gap-1.5">
              <Icon aria-hidden="true" className="size-4" />
              {t(`kind.${item.kind}`)}
            </span>
            {onVisitTime && !readOnly ? (
              <label className="flex items-center gap-2">
                <span className="text-caption text-fg-muted">{t('detail.visitTime')}</span>
                <TimeInput
                  id="detail-visit-time"
                  size="sm"
                  label={t('detail.visitTime')}
                  value={item.startTime ?? ''}
                  onChange={onVisitTime}
                  className="w-[9rem]"
                />
                {item.endTime && (
                  <span className="text-caption text-fg-muted">~ {fmt(item.endTime)}</span>
                )}
              </label>
            ) : (
              time && <span>{time}</span>
            )}
          </div>

          {/* 실험실 "쉬는 날 확인": 일정 칸에서 확인한 결과 */}
          <ClosedDayNote item={item} />
          {/* 실험실 "높은 곳 주의" (2026-12-22) */}
          {placeLike && item.place?.coords && <AltitudeNote coords={item.place.coords} />}
          {booking && <BookingSummary booking={booking} onOpen={onOpenBooking} />}
          {/* 근처 추천 (설정, 2026-12-15 합침): 가고 싶은 곳·관광공사·위키백과 */}
          {item && placeLike && (
            <NearPicks
              aside={
                readOnly ? undefined : <ReservedCheck itemId={item.id} checked={!!item.reserved} />
              }
              countryCode={countryCode}
              coords={item.place?.coords}
              placeName={item.place?.name ?? item.title}
              wishes={
                item.place?.coords && tripItems
                  ? wishesNear(item, item.place.coords, tripItems)
                  : []
              }
              onOpen={(p) =>
                openMapLink(
                  placeLink(
                    mapApp,
                    {
                      name: p.title,
                      ...(p.address ? { address: p.address } : {}),
                      coords: { lat: p.lat, lng: p.lng },
                    },
                    window.location.hostname,
                  ),
                )
              }
            />
          )}
          {/* 붙여 둔 이티켓·바우처 바로 열기 (입국 심사·체크인 때) */}
          {/* 액티비티 등 예약 문서도 여기서 붙이기·이름 바꾸기·지우기 (사용자 요청 2026-11-04) */}
          {booking && (
            <BookingDocs
              trip={docTrip ?? undefined}
              ownerKey={booking.id}
              canEdit={!readOnly && !!docTrip}
              compact={readOnly || !docTrip}
            />
          )}

          {/* 투어·티켓 예약 연결 (2026-11-26) — 예약이 없거나 이 일정에 연결한 예약일 때만 */}
          {!readOnly &&
            isAttachableStop(item) &&
            (!booking || booking.attachedItemId === item.id) && (
              <ItemBookingLink item={item} linkedId={booking?.id} />
            )}

          {/* 누를 수 없는 버튼은 보이지 않게 — 종류·정보에 맞는 것만 (docs/16 D1) */}
          <div className="grid grid-cols-4 gap-2 [&:has(>:nth-child(5))]:grid-cols-5">
            {placeLike && !inlineDirections && (
              <Action
                icon={<Navigation />}
                label={t('detail.directions')}
                onClick={onDirections}
                primary
              />
            )}
            {address && (
              <Action
                icon={<Copy />}
                label={t('detail.copyAddress')}
                onClick={() => void copyText(address, t('detail.addressCopied'))}
              />
            )}
            {placeLike && hasPlace && (
              <Action
                icon={<MapPinned />}
                label={t('detail.viewOnMap')}
                onClick={() => openMapLink(placeLink(mapApp, dest, window.location.hostname))}
              />
            )}
            {placeLike && !domestic && (
              <Action
                icon={<CarTaxiFront />}
                label={t('detail.taxi')}
                onClick={() => setTaxiOpen(true)}
              />
            )}
            {canReserve && (
              <Action
                icon={<CalendarCheck />}
                label={t('reserve.button')}
                onClick={() => setReserveOpen(true)}
              />
            )}
            {!readOnly && (
              <Action icon={<Pencil />} label={t('detail.edit')} onClick={() => onEdit()} />
            )}
          </div>

          {inlineDirections && (
            <section aria-label={t('detail.directions')} className="flex flex-col gap-2">
              <h3 className="text-body-2 font-semibold">{t('detail.directions')}</h3>
              <DirectionsPanel destination={dest} isDomestic={domestic} />
            </section>
          )}

          <dl className="flex flex-col gap-3 text-body-2">
            {placeLike && (
              <Info label={t('form.address')}>
                {address ? (
                  <span {...holdAddress} className="select-none [-webkit-touch-callout:none]">
                    {address}
                  </span>
                ) : (
                  <span className="flex flex-col items-start gap-1">
                    <span className="text-fg-muted">{t('detail.noAddress')}</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onEdit('address')}
                        className="font-semibold text-primary"
                      >
                        {t('detail.addAddress')}
                      </button>
                    )}
                  </span>
                )}
              </Info>
            )}
            {item.memo && (
              <Info label={t('form.memo')}>
                {item.memo}
                <MemoFx memo={item.memo} countryCode={countryCode} />
              </Info>
            )}
            {/* 메모에 붙인 사진·문서 (사용자 요청 2026-12-03) — 붙이기는 일정 고치기에서 */}
            <BookingDocs
              ownerKey={itemDocKey(item.id)}
              title={t('docs.itemTitle')}
              canEdit={false}
              compact
            />
            {item.url && (
              <Info label={t('form.url')}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary"
                >
                  {t('detail.openLink')}
                  <ExternalLink aria-hidden="true" className="size-4" />
                </a>
              </Info>
            )}
          </dl>

          {/* 실험실 "사진·영수증" (2026-11-11): 붙은 사진이 있을 때만 */}
          <ItemPhotos
            item={item}
            currency={countryCode ? COUNTRY_CURRENCY[countryCode] : undefined}
          />

          {reviewKind && <ItemReviews data={reviews} kind={reviewKind} />}

          {!readOnly && total > 1 && (
            <div className="flex items-center gap-2 rounded-card bg-bg-subtle py-1 pr-1 pl-4">
              <span className="flex-1 text-body-2 font-medium">
                {t('detail.order')}
                <span className="tabular ml-2 text-caption text-fg-muted" aria-live="polite">
                  {t('detail.position', { n: position, total })}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={position <= 1}
                onClick={onMoveUp}
                leading={<ArrowUp aria-hidden="true" className="size-4" />}
              >
                {t('detail.moveUp')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={position >= total}
                onClick={onMoveDown}
                leading={<ArrowDown aria-hidden="true" className="size-4" />}
              >
                {t('detail.moveDown')}
              </Button>
            </div>
          )}

          {!readOnly && onVisit && item.kind !== 'note' && (
            <div className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-fg-sub">{t('visit.detailLabel')}</span>
              <SegmentedControl
                label={t('visit.detailLabel')}
                value={item.visit ?? 'none'}
                onChange={(v) => onVisit(v === 'none' ? null : v)}
                options={[
                  { value: 'visited', label: t('visit.button.visited') },
                  { value: 'skipped', label: t('visit.button.skipped') },
                  { value: 'none', label: t('visit.none') },
                ]}
              />
            </div>
          )}

          {!readOnly && showDone && !onVisit && (
            <div className="flex items-center justify-between rounded-card bg-bg-subtle px-4 py-3">
              <label htmlFor="item-done" className="text-body-2 font-medium">
                {t('detail.done')}
              </label>
              <Switch id="item-done" checked={item.done ?? false} onCheckedChange={onToggleDone} />
            </div>
          )}

          {!readOnly && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                leading={<CalendarArrowUp aria-hidden="true" className="size-4" />}
                onClick={onMoveDay}
              >
                {t('detail.moveDay')}
              </Button>
              <Button
                variant="dangerSoft"
                leading={<Trash2 aria-hidden="true" className="size-4" />}
                onClick={onDelete}
              >
                {t('detail.delete')}
              </Button>
            </div>
          )}
        </div>
      )}
      {item && taxiOpen && (
        <TaxiCard
          open
          onClose={() => setTaxiOpen(false)}
          countryCode={countryCode}
          name={item.place?.name ?? item.title}
          address={address}
          googlePlaceId={item.place?.googlePlaceId}
          coords={item.place?.coordsSource === 'google' ? undefined : item.place?.coords}
        />
      )}
      {item && canReserve && reserveOpen && (
        <ReserveSheet
          open
          onOpenChange={setReserveOpen}
          name={item.place?.name ?? item.title}
          // 음식점 예약과 연결된 일정은 예약에 붙여 둔다 (예약 화면 카드와 같은 링크)
          links={reserveBooking ? reserveBooking.reserveLinks : item.reserveLinks}
          onSave={
            readOnly
              ? undefined
              : (links) =>
                  reserveBooking
                    ? bookingRepo.update(reserveBooking.id, { reserveLinks: links })
                    : itemRepo.update(item.id, { reserveLinks: links })
          }
        />
      )}
      {item && reviewKind && tripId && reviewOpen && (
        <Suspense fallback={null}>
          <ReviewSheet
            open={reviewOpen}
            onOpenChange={setReviewOpen}
            tripId={tripId}
            item={item}
            kind={reviewKind}
            domestic={domestic}
            near={near}
            existing={mine}
            onSaved={() => setReviewVersion((v) => v + 1)}
          />
        </Suspense>
      )}
    </BottomSheet>
  );
}

function Action({
  icon,
  label,
  onClick,
  primary = false,
  disabled = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1.5 rounded-btn py-2 text-micro text-fg-sub disabled:opacity-40"
    >
      <span
        aria-hidden="true"
        className={`grid size-11 place-items-center rounded-full [&>svg]:size-5 ${primary ? 'bg-primary text-on-primary' : 'bg-bg-subtle text-fg'}`}
      >
        {icon}
      </span>
      {label}
    </button>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption font-medium text-fg-muted">{label}</dt>
      <dd className="m-0 whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

/** 연결된 예약 요약: 항공·기차는 표 모양, 숙소는 체크인·아웃, 나머지는 이름·시간·터미널·좌석. 예약번호 복사, 예약 보기 (docs/16 D2) */
function BookingSummary({
  booking: b,
  onOpen,
}: {
  booking: Booking;
  onOpen?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const when = [time(b.start.time), b.end?.time ? time(b.end.time) : undefined]
    .filter(Boolean)
    .join(' – ');
  const extra = [
    b.details?.terminal && t('detail.departTerminal', { t: b.details.terminal }),
    b.details?.arrivalTerminal && t('detail.arriveTerminal', { t: b.details.arrivalTerminal }),
    b.details?.seat && t('bookings.seatValue', { seat: b.details.seat }),
  ].filter(Boolean);
  return (
    <section
      aria-label={t('detail.booking')}
      className="flex flex-col gap-1.5 rounded-card border border-line bg-bg-subtle/60 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption font-medium text-fg-muted">{t(`bookingKind.${b.kind}`)}</span>
        {onOpen && (
          <button type="button" onClick={onOpen} className="text-caption font-medium text-primary">
            {t('detail.openBooking')}
          </button>
        )}
      </div>
      {b.kind === 'flight' ? (
        <FlightTicket booking={b} />
      ) : b.kind === 'train' ? (
        <TrainTicket booking={b} />
      ) : b.kind === 'lodging' ? (
        <LodgingBody booking={b} />
      ) : (
        <>
          <p className="text-body-2 font-semibold">
            {b.title}
            {when && <span className="tabular ml-2 font-normal text-fg-sub">{when}</span>}
          </p>
          {extra.length > 0 && <p className="text-caption text-fg-sub">{extra.join(' · ')}</p>}
        </>
      )}
      {b.confirmationNo && (
        <button
          type="button"
          onClick={() => void copyText(b.confirmationNo!, t('bookings.copied'))}
          aria-label={t('bookings.copyNo', { no: b.confirmationNo })}
          className="self-start rounded-btn bg-surface px-2 py-1 font-mono text-caption"
        >
          {t('detail.confirmationNo', { no: b.confirmationNo })} ⧉
        </button>
      )}
    </section>
  );
}
