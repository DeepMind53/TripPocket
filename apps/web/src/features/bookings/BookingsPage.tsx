import type { Booking } from '@trippocket/shared';
import { BookingNotices } from './BookingNotices';
import { Plus, BedDouble, Plane, Ticket } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useTranslation } from '../../i18n';
import { useParams, useSearchParams } from 'react-router';
import { useCanEdit } from '../../data/tripRoles';
import { useTrip, useTripBookings } from '../../data/hooks';
import { isDomesticTrip } from '../../domain/tripPlace';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { Button, EmptyState, Skeleton } from '../../shared/ui';
import { BookingCard } from './BookingCard';
import { BookingFormSheet } from './BookingFormSheet';
import { attachmentRepo } from '../../data/repositories/attachmentRepo';
import { useSettings } from '../../data/settingsStore';
import { bookingDone, doneLast, doneStamp } from '../../domain/bookingDone';

const GROUPS = [
  { key: 'groupFlight', kinds: ['flight'] },
  { key: 'groupLodging', kinds: ['lodging'] },
  { key: 'groupRestaurant', kinds: ['restaurant'] },
  { key: 'groupTransport', kinds: ['transfer', 'train', 'car'] },
  { key: 'groupTicket', kinds: ['tour', 'ticket'] },
  { key: 'groupOther', kinds: ['other'] },
] as const satisfies ReadonlyArray<{ key: string; kinds: ReadonlyArray<Booking['kind']> }>;

/** S-16 예약: 종류별로 묶어 날짜순 */
export function BookingsPage() {
  const { t } = useTranslation();
  const { tripId = '' } = useParams();
  const trip = useTrip(tripId);
  const bookings = useTripBookings(tripId);
  // 보기 전용으로 공유받은 여행: 추가·수정 없이 보기만 (data/tripRoles.ts)
  const canEdit = useCanEdit(tripId);
  const domestic = trip ? isDomesticTrip(trip) : true;
  const [formOpen, setFormOpen] = useRouteSheet('booking-form');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newKind, setNewKind] = useState<Booking['kind'] | undefined>(undefined);
  // 빠른 메뉴 바우처에서 이름을 누르면 ?focus=예약id — 그 예약으로 스크롤 (사용자 요청 2026-11-02)
  const [params] = useSearchParams();
  const focus = params.get('focus');
  const ready = !!bookings;
  // 설정 "지난 예약 도장" (2026-12-28 실험실에서): 끝난 예약은 흐리게 + 도장, 묶음 아래로
  const stampOn = useSettings((s) => s.pastStamp);
  useEffect(() => {
    if (!focus || !ready) return;
    document
      .getElementById(`booking-${focus}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focus, ready]);

  // 문서: 서버에만 있는 것은 기기로 받아 두고, 기기에만 있는 것은 올린다 (docs/20 G2)
  useEffect(() => {
    // 실패하면(서버 꺼짐 등) 다음에 열 때 다시
    if (trip && navigator.onLine) attachmentRepo.syncTrip(trip).catch(() => {});
  }, [trip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip || !bookings) return <Skeleton rows={2} />;
  const editing = bookings.find((b) => b.id === editingId);

  const openForm = (b?: Booking, kind?: Booking['kind']) => {
    setEditingId(b?.id ?? null);
    setNewKind(kind);
    setFormOpen(true);
  };

  return (
    <div className="flex flex-col">
      {bookings.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={t('bookings.emptyTitle')}
          description={t('bookings.emptyDesc')}
          {...(canEdit
            ? {
                action: (
                  <div className="flex flex-col items-center gap-2">
                    <Button
                      size="lg"
                      leading={<Plus aria-hidden="true" className="size-5" />}
                      onClick={() => openForm()}
                    >
                      {t('bookings.emptyCta')}
                    </Button>
                    {/* 바로 고르기 (docs/20 U5) */}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        leading={<Plane aria-hidden="true" className="size-4" />}
                        onClick={() => openForm(undefined, 'flight')}
                      >
                        {t('bookings.emptyFlight')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        leading={<BedDouble aria-hidden="true" className="size-4" />}
                        onClick={() => openForm(undefined, 'lodging')}
                      >
                        {t('bookings.emptyLodging')}
                      </Button>
                    </div>
                  </div>
                ),
              }
            : {})}
        />
      ) : (
        <div className="flex flex-col gap-6 px-5 pt-3">
          {/* 실험실: 좌측 통행·현장 결제 */}
          <BookingNotices trip={trip} bookings={bookings} />
          {canEdit && (
            <Button
              variant="secondary"
              fullWidth
              leading={<Plus aria-hidden="true" className="size-4" />}
              onClick={() => openForm()}
            >
              {t('bookings.add')}
            </Button>
          )}
          {GROUPS.map((g) => {
            const all = bookings.filter((b) => (g.kinds as readonly string[]).includes(b.kind));
            if (all.length === 0) return null;
            const now = new Date();
            const done = (b: Booking) => stampOn && bookingDone(b, trip.timezone, now);
            const list = stampOn ? doneLast(all, done) : all;
            return (
              <section
                key={g.key}
                aria-label={t(`bookings.${g.key}`)}
                className="flex flex-col gap-2"
              >
                <h2 className="text-caption font-medium text-fg-muted">{t(`bookings.${g.key}`)}</h2>
                <ul className="flex flex-col gap-2">
                  {list.map((b) => (
                    <BookingCard
                      key={b.id}
                      booking={b}
                      highlight={b.id === focus}
                      stamp={done(b) ? t(`lab5.stamp.${doneStamp(b.kind)}`) : undefined}
                      domestic={domestic}
                      canEdit={canEdit}
                      onOpen={() => canEdit && openForm(b)}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <BookingFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        trip={trip}
        booking={editing}
        initialKind={newKind}
      />
    </div>
  );
}
