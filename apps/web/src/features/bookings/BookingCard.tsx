import { useTimeText } from '../common/useTimeText';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { nightsBetween, todayIn, type Booking } from '@trippocket/shared';
import { Link } from 'react-router';
import { notchArcClass, TICKET_NOTCH_STYLE, useTicketNotch } from '../../shared/ui/useTicketNotch';
import {
  BadgePercent,
  BedDouble,
  CalendarCheck,
  Copy,
  EggFried,
  ExternalLink,
  Luggage,
  MapPin,
  Plane,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from '../../i18n';
import { copyText } from '../../shared/lib/clipboard';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BookingKindIcon } from '../common/BookingKindIcon';
import { membershipFor, useTravelProfile } from '../../data/travelProfile';
import { SunPlane } from './SunPlane';
import { FlightInfoBar } from './FlightInfoBar';
import { LayoverLine } from './LayoverLine';
import { TransportStatusLine } from './TransportStatusLine';
import { bookingTransport } from '../../domain/transportStatus';
import { useTripBookings } from '../../data/hooks';
import { routeColor } from '../../shared/ui/routeColor';
import { cn } from '../../shared/lib/cn';
import { airportColorIndex } from '../../domain/airportColors';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { ReserveSheet } from '../itinerary/ReserveSheet';
import { useState } from 'react';

/** S-16 예약 카드. 항공 = 탑승권 모양, 숙소 = 체크인·체크아웃 (docs/05 §3 S-09) */
export function BookingCard({
  booking,
  onOpen,
  highlight = false,
  domestic = true,
  canEdit = false,
  stamp,
}: {
  booking: Booking;
  /** 실험실 "지난 예약 도장": 끝난 예약 — 흐리게 + 기울인 선 도장 */
  stamp?: string | undefined;
  onOpen: () => void;
  /** 국내 여행 — 음식점 예약 앱 버튼 (실험실, 2026-12-04) */
  domestic?: boolean;
  /** 예약 앱 링크 붙이기 */
  canEdit?: boolean;
  /** 빠른 메뉴 바우처에서 눌러 온 예약 — 테두리로 표시 */
  highlight?: boolean;
}) {
  const { t } = useTranslation();
  const b = booking;
  // 마이 → 개인정보의 항공사 회원번호 (예약 항공사·편명과 맞을 때, 2026-11-02)
  const member = useTravelProfile((p) =>
    b.kind === 'flight'
      ? membershipFor(p.memberships, { provider: b.provider, flightNo: b.details?.flightNo })
      : undefined,
  );
  const ticket = b.kind === 'flight' || b.kind === 'train';
  // 음식점 예약 앱 (2026-12-04, 2026-12-12부터 늘 켜짐)
  const reserveOn = domestic && b.kind === 'restaurant';
  const [reserveOpen, setReserveOpen] = useState(false);
  // 투어·티켓: 예약번호와 바우처 열기를 한 줄에 (사용자 요청 2026-11-26)
  const voucherInline =
    (b.kind === 'tour' || b.kind === 'ticket') && !!b.confirmationNo && !!b.details?.voucherUrl;
  // 탑승권 양 끝 반원 홈: 카드를 실제로 도려낸다 (마스크) — 구멍을 덧그리면 카드 테두리 선이 홈 안에 남는다 (사용자 제보 2026-11-10).
  // 홈 높이 = 절취선 위치라 실제 위치를 재서 --perf-y로
  const { cardRef, perfRef } = useTicketNotch<HTMLLIElement, HTMLDivElement>();
  const priceLink = (
    <Link
      to={`/lodging-price?trip=${b.tripId}&booking=${b.id}`}
      className="flex h-10 items-center gap-1 text-caption font-medium text-primary"
    >
      <BadgePercent aria-hidden="true" className="size-4" />
      {t('lodgingPrice.button')}
    </Link>
  );
  return (
    <li
      ref={cardRef}
      id={`booking-${b.id}`}
      style={ticket ? TICKET_NOTCH_STYLE : undefined}
      className={`relative overflow-hidden rounded-card border bg-surface shadow-card [&>[data-perf]+*]:border-t-transparent [&>[data-perf]:last-child]:hidden ${highlight ? 'border-primary ring-2 ring-primary' : 'border-line'} ${stamp ? 'opacity-70' : ''}`}
    >
      {stamp && (
        <span className="pointer-events-none absolute top-3 right-12 z-[1] -rotate-8 rounded-chip border-2 border-fg-muted px-2 py-0.5 text-caption font-semibold text-fg-muted">
          {stamp}
        </span>
      )}
      {/* 홈 가장자리 반원 테두리 (2026-11-10) */}
      {ticket && (
        <>
          <span aria-hidden="true" className={notchArcClass('left')} />
          <span aria-hidden="true" className={notchArcClass('right')} />
        </>
      )}
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('bookings.edit', { title: b.title })}
        className="block w-full p-4 text-left"
      >
        {b.kind === 'flight' ? (
          <FlightTicket booking={b} />
        ) : b.kind === 'lodging' ? (
          <LodgingBody booking={b} />
        ) : (
          <BasicBody booking={b} />
        )}
      </button>
      {/* 탑승권 절취선 (docs/29 §4.5, 사용자 결정 Q11: 항공·기차·버스만) — 양 끝 홈은 위 마스크가 도려낸다.
          바로 아래 줄의 점선 위 테두리는 이 선과 겹치지 않게 숨긴다 */}
      {ticket && (
        <div
          ref={perfRef}
          data-perf=""
          aria-hidden="true"
          className="mx-4 border-t-[1.5px] border-dashed border-line"
        />
      )}
      {b.details?.voucherUrl && !voucherInline && (
        <div className="flex justify-end border-t border-dashed border-line px-4">
          <a
            href={b.details.voucherUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 items-center gap-1 text-caption font-medium text-primary"
          >
            {t('bookings.voucherOpen')}
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </div>
      )}
      {/* 숙소 최저가 (늘 켜짐): 이 숙소 이름·날짜로 아고다 경로별·예약 앱 링크 (docs/28 Q5).
          예약번호가 있으면 그 줄 오른쪽으로 (사용자 요청 2026-12-03) */}
      {b.kind === 'lodging' && !b.confirmationNo && (
        <div className="flex justify-end border-t border-dashed border-line px-4">{priceLink}</div>
      )}
      {reserveOn && (
        <div className="flex justify-end border-t border-dashed border-line px-4">
          <button
            type="button"
            onClick={() => setReserveOpen(true)}
            className="flex h-10 items-center gap-1 text-caption font-medium text-primary"
          >
            <CalendarCheck aria-hidden="true" className="size-4" />
            {t('reserve.button')}
          </button>
          {reserveOpen && (
            <ReserveSheet
              open
              onOpenChange={setReserveOpen}
              name={b.title}
              links={b.reserveLinks}
              onSave={
                canEdit ? (links) => bookingRepo.update(b.id, { reserveLinks: links }) : undefined
              }
            />
          )}
        </div>
      )}
      {/* 공항·지연·체크인·주차·수하물·공항버스는 버튼으로, 누르면 아래 작은 칸 (2026-12-15 사용자 요청) */}
      {/* 실험실 "환승 시간 점검" (2026-12-22): 갈아타는 항공편 카드 위에 */}
      {b.kind === 'flight' && <LayoverLine booking={b} />}
      {b.kind === 'flight' && <FlightInfoBar booking={b} />}
      {/* 실험실 "열차 운행 정보"·"여객선 운항 상태" (2026-12-12) */}
      <TransportStatusLine target={bookingTransport(b)} />
      {member && (
        <div className="flex items-center justify-between gap-2 border-t border-dashed border-line px-4 py-1.5">
          <span className="tabular min-w-0 truncate text-caption text-fg-sub">
            {t('bookings.member')}{' '}
            <strong className="font-mono font-medium tracking-wide text-fg">{member.number}</strong>
            {member.tier && ` · ${member.tier}`}
          </span>
          <button
            type="button"
            aria-label={t('bookings.copyMember', { no: member.number })}
            onClick={() => void copyText(member.number, t('bookings.copied'))}
            className="flex h-10 items-center gap-1 px-1 text-caption font-medium text-primary"
          >
            <Copy aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
      {/* 예약번호 바로 오른쪽에 복사, 줄 끝에 바우처·최저가 비교 (사용자 요청 2026-12-03) */}
      {b.confirmationNo && (
        <div className="flex items-center gap-2 border-t border-dashed border-line px-4 py-1.5">
          <span className="tabular min-w-0 truncate text-caption text-fg-sub">
            {t('bookings.confirmationNo')}{' '}
            <strong className="font-mono font-medium tracking-wide whitespace-nowrap text-primary">
              {b.confirmationNo}
            </strong>
          </span>
          <button
            type="button"
            aria-label={t('bookings.copyNo', { no: b.confirmationNo })}
            onClick={() => void copyText(b.confirmationNo as string, t('bookings.copied'))}
            className="-ml-1 flex h-10 shrink-0 items-center gap-1 px-1 text-caption font-medium text-primary"
          >
            <Copy aria-hidden="true" className="size-4" />
          </button>
          {b.kind === 'lodging' && <span className="ml-auto shrink-0">{priceLink}</span>}
          {voucherInline && b.details?.voucherUrl && (
            <a
              href={b.details.voucherUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto flex h-10 shrink-0 items-center gap-1 text-caption font-medium text-primary"
            >
              {t('bookings.voucherOpen')}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>
      )}
    </li>
  );
}

/** 탑승권 모양 항공편 (예약 탭·일정 화면·일정 상세가 함께 씀) */
export function FlightTicket({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation();
  // 공항마다 색 점선 — 갈 때·올 때 공항이 다르면 색이 달라 바로 보인다 (2026-11-25 사용자 요청)
  const colors = airportColorIndex(useTripBookings(b.tripId));
  const colorOf = (code: string | undefined) => {
    const i = code ? colors.get(code.trim().toUpperCase()) : undefined;
    return i === undefined ? undefined : routeColor(i).line;
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-caption text-fg-sub">
        <span className="flex items-center gap-1.5">
          <Plane aria-hidden="true" className="size-4 text-primary" />
          {[b.provider, b.details?.flightNo].filter(Boolean).join(' ') || b.title}
        </span>
        <span className="tabular">{formatMonthDay(b.start.date)}</span>
      </div>
      <div className="tabular flex items-center gap-3">
        <Point
          code={b.start.place}
          time={b.start.time}
          terminal={b.details?.terminal}
          color={colorOf(b.start.place)}
        />
        <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-fg-muted" />
        <SunPlane booking={b} />
        <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-fg-muted" />
        <Point
          code={b.end?.place}
          time={b.end?.time}
          terminal={b.details?.arrivalTerminal}
          align="end"
          color={colorOf(b.end?.place)}
        />
      </div>
      {(b.details?.seat || b.details?.baggage) && (
        <p className="text-caption text-fg-sub">
          {b.details.baggage && !b.details.seat && <InlineIcon icon={Luggage} />}
          {[
            b.details.seat && t('bookings.seatValue', { seat: b.details.seat }),
            b.details.baggage && t('bookings.baggageValue', { v: b.details.baggage }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
    </div>
  );
}

function Point({
  code,
  time,
  terminal,
  align = 'start',
  color,
}: {
  code: string | undefined;
  time: string | undefined;
  terminal?: string | undefined;
  align?: 'start' | 'end';
  /** 공항 색 (같은 여행 항공이 둘 이상일 때) — 점선 테두리 */
  color?: string | undefined;
}) {
  const { time: fmt } = useTimeText();
  return (
    <span className={`flex flex-col ${align === 'end' ? 'items-end' : ''}`}>
      <span
        data-airport-color={color}
        className={cn(
          'font-mono text-[28px] leading-none font-medium tracking-tight',
          color && 'rounded-chip border-2 border-dashed px-1 py-0.5',
        )}
        style={color ? { borderColor: color } : undefined}
      >
        {code || '—'}
      </span>
      <span className="mt-1 text-body-2 text-fg-sub">{fmt(time) ?? '--:--'}</span>
      {terminal && <span className="text-micro text-fg-muted">{terminal}</span>}
    </span>
  );
}

export function LodgingBody({ booking: b }: { booking: Booking }) {
  const { time } = useTimeText();
  const { t } = useTranslation();
  const nights = b.end ? nightsBetween(b.start.date, b.end.date) : 0;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-body-1">
        <BedDouble aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="line-clamp-2">{b.title}</span>
        {nights > 0 && (
          <span className="ml-auto shrink-0 rounded-full bg-primary-weak px-2 py-0.5 text-micro text-primary">
            {t('bookings.nights', { n: nights })}
          </span>
        )}
      </p>
      <div className="tabular grid grid-cols-2 gap-2 text-caption">
        <span className="flex flex-col">
          <span className="text-fg-muted">{t('bookings.checkIn')}</span>
          <span className="text-body-2">
            {formatMonthDay(b.start.date)} {time(b.start.time) ?? ''}
          </span>
        </span>
        {b.end && (
          <span className="flex flex-col">
            <span className="text-fg-muted">{t('bookings.checkOut')}</span>
            <span className="text-body-2">
              {formatMonthDay(b.end.date)} {time(b.end.time) ?? ''}
            </span>
          </span>
        )}
      </div>
      {/* 조식 있음·없음을 한눈에 (사용자 요청 2026-10-26) */}
      {b.details?.breakfast ? (
        <p className="self-start rounded-full bg-primary-weak px-2 py-0.5 text-caption font-medium text-primary">
          <InlineIcon icon={EggFried} className="text-current" />
          {b.details.breakfastDates
            ? t('bookings.breakfastSome', {
                days: b.details.breakfastDates.map(formatMonthDay).join(', '),
              })
            : t('bookings.breakfastAll')}
        </p>
      ) : (
        <p className="self-start rounded-full bg-bg-subtle px-2 py-0.5 text-caption text-fg-sub">
          {t('bookings.noBreakfast')}
        </p>
      )}
      {(b.details?.roomType || b.details?.partySize) && (
        <p className="truncate text-caption text-fg-sub">
          {[
            b.details.roomType,
            b.details.partySize && t('bookings.partySizeValue', { n: b.details.partySize }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {b.details?.address && (
        <p className="truncate text-caption text-fg-muted">{b.details.address}</p>
      )}
      <BookingExtras booking={b} />
    </div>
  );
}

/** "12월23일 (목요일)" */
const WEEKDAY_LONG = new Intl.DateTimeFormat('ko', { weekday: 'long', timeZone: 'UTC' });
const longDay = (date: string, t: ReturnType<typeof useTranslation>['t']) => {
  const [, m = 0, d = 0] = date.split('-').map(Number);
  const w = WEEKDAY_LONG.format(new Date(`${date}T00:00:00Z`));
  return t('date.monthDayLong', { m, d, w });
};

/**
 * 기차·버스 (사용자 요청 2026-11-03):
 * KTX 12월23일 (목요일)
 * 동대구역 13:32 ┈┈ 수원역 15:44 (일정 화면은 점선 위에 직선거리)  ← 탑승권 모양 (docs/29 §4.5, 사용자 결정 Q11 2026-11-09): 역 이름 크게, 시각은 아래
 */
export function TrainTicket({
  booking: b,
  distance,
}: {
  booking: Booking;
  /** 출발역 → 도착역 직선거리 글 — 점선 위에 (일정 화면, 사용자 요청 2026-12-10) */
  distance?: string | undefined;
}) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const end = (place: string | undefined, at: string | undefined, align: 'start' | 'end') => (
    <span className={`flex min-w-0 flex-col ${align === 'end' ? 'items-end text-right' : ''}`}>
      <span className="line-clamp-2 text-title-2">{place || '—'}</span>
      <span className="tabular text-body-2 text-fg-sub">{time(at) ?? '--:--'}</span>
    </span>
  );
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-start gap-1.5">
        <BookingKindIcon booking={b} className="mt-1 size-4 shrink-0 text-primary" />
        <span className="text-body-1">
          {b.title} <span className="tabular">{longDay(b.start.date, t)}</span>
        </span>
      </span>
      {(b.start.place || b.end?.place) && (
        <span className="flex items-end gap-3">
          {end(b.start.place, b.start.time, 'start')}
          {b.end && (
            <>
              <span className="mb-3 flex min-w-6 flex-1 flex-col items-center gap-1">
                {distance && (
                  <span className="tabular max-w-full truncate text-micro text-fg-muted">
                    {distance}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className="h-px w-full border-t border-dashed border-fg-muted"
                />
              </span>
              {end(b.end.place, b.end.time, 'end')}
            </>
          )}
        </span>
      )}
      {b.details?.seat && <span className="text-caption text-fg-sub">{b.details.seat}</span>}
      <BookingExtras booking={b} />
    </div>
  );
}

/**
 * 렌터카 (사용자 요청 2026-12-16): "렌터카 EV9" 다음 줄에 수령·반납을 일자·시간·장소 순으로
 */
function CarBody({ booking: b }: { booking: Booking }) {
  const { time } = useTimeText();
  const { t } = useTranslation();
  const when = (p: NonNullable<Booking['end']>) =>
    [formatMonthDay(p.date), time(p.time), p.place].filter(Boolean).join(' ');
  return (
    <div className="flex items-start gap-3">
      <BookingKindIcon booking={b} className="mt-0.5 size-4 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1 flex-col">
        {b.details?.plate ? (
          // 차량번호가 있으면 크게 — 주차장에서 내 차 찾기 (2026-12-17 사용자 요청)
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="tabular text-title-2 font-semibold">{b.details.plate}</span>
            <span className="truncate text-body-2 text-fg-muted">
              {b.details.carModel ?? t('bookingKind.car')}
            </span>
          </span>
        ) : (
          <span className="text-body-1">
            <span className="mr-1.5 text-body-2 text-fg-muted">{t('bookingKind.car')}</span>
            {b.title}
          </span>
        )}
        <span className="tabular text-caption text-fg-sub">
          {t('bookings.pickupValue', { when: when(b.start) })}
        </span>
        {b.end && (
          <span className="tabular text-caption text-fg-sub">
            {t('bookings.returnValue', { when: when(b.end) })}
          </span>
        )}
        {b.details?.address && (
          <span className="truncate text-caption text-fg-muted">{b.details.address}</span>
        )}
        {b.details?.insurance && (
          <span className="truncate text-caption text-fg-sub">
            <InlineIcon icon={ShieldCheck} />
            {t('bookings.insuranceValue', { v: b.details.insurance })}
          </span>
        )}
        <BookingExtras booking={b} />
      </span>
    </div>
  );
}

function BasicBody({ booking: b }: { booking: Booking }) {
  const { time } = useTimeText();
  const { t } = useTranslation();
  if (b.kind === 'train') return <TrainTicket booking={b} />;
  if (b.kind === 'car') return <CarBody booking={b} />;
  return (
    <div className="flex items-start gap-3">
      <BookingKindIcon booking={b} className="mt-0.5 size-4 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-1">{b.title}</span>
        <span className="tabular text-caption text-fg-muted">
          {t(`bookingKind.${b.kind}`)} · {formatMonthDay(b.start.date)} {time(b.start.time) ?? ''}
          {b.start.place ? ` · ${b.start.place}` : ''}
          {b.details?.partySize
            ? ` · ${t('bookings.partySizeValue', { n: b.details.partySize })}`
            : ''}
        </span>
        {b.details?.address && (
          <span className="truncate text-caption text-fg-muted">{b.details.address}</span>
        )}
        {b.details?.meetingPoint && (
          <span className="truncate text-caption text-fg-sub">
            <InlineIcon icon={MapPin} />
            {t('bookings.meetingValue', { v: b.details.meetingPoint })}
          </span>
        )}
        {b.details?.insurance && (
          <span className="truncate text-caption text-fg-sub">
            <InlineIcon icon={ShieldCheck} />
            {t('bookings.insuranceValue', { v: b.details.insurance })}
          </span>
        )}
        <BookingExtras booking={b} />
      </span>
    </div>
  );
}

/** 결제 상태·무료 취소 마감 (2026-10-28) — 마감이 지나면 흐리게 */
function BookingExtras({ booking: b }: { booking: Booking }) {
  const { t } = useTranslation();
  const d = b.details;
  if (!d?.payment && !d?.cancelBy) return null;
  const passed =
    !!d.cancelBy && d.cancelBy < todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {d.payment && (
        <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-micro text-fg-sub">
          {t(`bookings.paymentValue.${d.payment}`)}
        </span>
      )}
      {d.cancelBy && (
        <span
          className={
            passed
              ? 'rounded-full bg-bg-subtle px-2 py-0.5 text-micro text-fg-muted'
              : 'tabular rounded-full bg-success/10 px-2 py-0.5 text-micro text-success'
          }
        >
          {passed
            ? t('bookings.cancelPassed')
            : t('bookings.cancelByValue', { date: formatMonthDay(d.cancelBy) })}
        </span>
      )}
    </span>
  );
}
