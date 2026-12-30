import { addDays, shareExpired, todayIn, type ShareExpiry, type Trip } from '@trippocket/shared';
import { Copy, FileDown, Image, Link2, Link2Off, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  inviteUrl,
  shareApi,
  shareUrl,
  type JoinRequest,
  type Member,
  type ShareLink,
} from '../../data/api/share';
import { useAuth } from '../../data/authStore';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { backupFileName, createTripBackup } from '../../data/services/backupService';
import { tripToText } from '../common/shareText';
import { useTripWeather } from '../common/useTripWeather';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { useTimeText } from '../common/useTimeText';
import { copyText } from '../../shared/lib/clipboard';
import { textToImage } from '../../shared/lib/textImage';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import {
  BottomSheet,
  Button,
  confirmAction,
  SegmentedControl,
  Switch,
  toast,
} from '../../shared/ui';
import { saveFile } from '../backup/backupUtils';
import { leaveTrip } from '../trips/leaveTrip';

/**
 * S-25 공유·내보내기 / 초대 (2026-12-15 사용자 요청으로 여행 메뉴에서 나눔).
 * share: 텍스트·이미지·파일(서버 없이) + 보기 전용 링크. invite: 초대 링크·참여 요청·멤버 (S-24)
 */
export function ShareSheet({
  trip,
  open,
  onOpenChange,
  mode = 'share',
}: {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: 'share' | 'invite';
}) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const navigate = useNavigate();

  const leave = (myId: string) =>
    leaveTrip(trip, myId, () => {
      onOpenChange(false);
      void navigate('/trips', { replace: true });
    });
  const loggedIn = useAuth((s) => s.status === 'user');
  // 글·이미지의 날짜 옆 날씨 (2026-11-25)
  const weather = useTripWeather(trip);
  const [link, setLink] = useState<ShareLink | null>(null);
  const [sensitive, setSensitive] = useState(false);
  // 새 링크 기한 (docs/35 B11): 기본 여행 끝날 때까지, 이미 끝난 여행이면 30일 (바로 닫히지 않게)
  const [expiry, setExpiry] = useState<ShareExpiry>(() =>
    shareExpired(addDays(trip.endDate, 1), todayIn(trip.timezone)) ? 'd30' : 'trip',
  );
  const [members, setMembers] = useState<Member[] | null>(null);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');
  const [busy, setBusy] = useState(false);
  // 못 물어본 것을 "링크 없음"으로 보이면 이미 켜진 링크를 모른다 (2026-12-30)
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const myRole = members?.find((m) => m.me)?.role;

  useEffect(() => {
    if (!open || !loggedIn) return;
    // 시트를 닫거나 다른 여행으로 바뀐 뒤 늦게 온 응답은 버린다
    let alive = true;
    void shareApi.get(trip.id).then((r) => {
      if (!alive) return;
      setLink(r.ok ? r.data.share : null);
      setFailed(!r.ok);
    });
    void shareApi.members(trip.id).then((r) => {
      if (!alive) return;
      setMembers(r.ok ? r.data.members : null);
      setRequests(r.ok ? (r.data.requests ?? []) : []);
    });
    return () => {
      alive = false;
    };
  }, [open, loggedIn, trip.id, tries]);

  // 누른 순간 기기 DB에서 읽는다 (화면이 아직 불러오는 중이어도 빈 일정이 복사되지 않게). 일정·예약은 함께 읽는다
  const text = async () => {
    const [items, bookings] = await Promise.all([
      itemRepo.listByTrip(trip.id),
      bookingRepo.listByTrip(trip.id),
    ]);
    return tripToText(trip, items, bookings, time, weather);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      toast(t('share.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t(mode === 'invite' ? 'trips.menuInvite' : 'share.title')}
    >
      <div className="flex flex-col gap-5">
        {mode === 'invite' && !loggedIn && (
          <p className="text-caption text-fg-muted">{t('share.offline')}</p>
        )}
        {mode === 'share' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Tile
                icon={<Copy />}
                label={t('share.text')}
                onClick={() =>
                  void run(async () => {
                    await copyText(await text(), t('share.textCopied'));
                  })
                }
              />
              <Tile
                icon={<Image />}
                label={t('share.image')}
                onClick={() =>
                  void run(async () => {
                    const blob = await textToImage((await text()).split('\n'));
                    await saveFile(`${trip.title}.png`, blob, trip.title, 'image/png');
                  })
                }
              />
              <Tile
                icon={<FileDown />}
                label={t('share.file')}
                onClick={() =>
                  void run(async () => {
                    const file = await createTripBackup(trip.id);
                    await saveFile(
                      backupFileName(file).replace('backup', 'trip'),
                      JSON.stringify(file),
                      trip.title,
                    );
                  })
                }
              />
            </div>
            <p className="-mt-2 text-caption text-fg-muted">{t('share.exportHint')}</p>

            <section className="flex flex-col gap-3 rounded-card border border-line p-4">
              <h3 className="flex items-center gap-2 text-body-1 font-semibold">
                <Link2 aria-hidden="true" className="size-5 text-primary" />
                {t('share.link')}
              </h3>
              {!loggedIn ? (
                // 로그인했던 기기가 서버에 닿지 않을 때 (앱은 로그인한 사람만 씀)
                <p className="text-caption text-fg-muted">{t('share.offline')}</p>
              ) : failed ? (
                <div className="flex items-center justify-between gap-3">
                  <p role="status" className="text-caption text-fg-sub">
                    {t('share.linkCheckFailed')}
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => setTries((n) => n + 1)}>
                    {t('sync.retry')}
                  </Button>
                </div>
              ) : link ? (
                <>
                  <p className="text-caption text-fg-sub">
                    {link.includeSensitive ? t('share.linkWithSensitive') : t('share.linkSafe')}
                  </p>
                  {link.expiry && (
                    <ExpiryPicker
                      value={link.expiry}
                      until={link.until ?? null}
                      onChange={(next) =>
                        void runWithToast(
                          () => shareApi.setExpiry(trip.id, next),
                          t('common.failed'),
                        ).then((r) => r?.ok && setLink(r.data.share))
                      }
                    />
                  )}
                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      onClick={() => void copyText(shareUrl(link.id), t('share.linkCopied'))}
                    >
                      {t('share.copyLink')}
                    </Button>
                    <Button
                      variant="secondary"
                      loading={busy}
                      onClick={() =>
                        void run(async () => {
                          const res = await runWithToast(
                            () => shareApi.revoke(trip.id),
                            t('share.revokeFailed'),
                          );
                          if (res?.ok) {
                            setLink(null);
                            toast(t('share.linkOff'));
                          }
                        })
                      }
                    >
                      <Link2Off aria-hidden="true" className="size-4" />
                      {t('share.turnOff')}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-body-2">{t('share.includeSensitive')}</span>
                    <Switch
                      label={t('share.includeSensitive')}
                      checked={sensitive}
                      onCheckedChange={setSensitive}
                    />
                  </div>
                  <ExpiryPicker value={expiry} until={null} onChange={setExpiry} />
                  <Button
                    loading={busy}
                    onClick={() =>
                      void run(async () => {
                        const r = await shareApi.create(trip.id, sensitive, expiry);
                        if (!r.ok) throw new Error(r.reason);
                        setLink(r.data.share);
                        await copyText(shareUrl(r.data.share.id), t('share.linkCopied'));
                      })
                    }
                  >
                    {t('share.makeLink')}
                  </Button>
                </>
              )}
            </section>
          </>
        )}

        {mode === 'invite' && loggedIn && myRole === 'owner' && (
          <section className="flex flex-col gap-3 rounded-card border border-line p-4">
            <h3 className="flex items-center gap-2 text-body-1 font-semibold">
              <UserPlus aria-hidden="true" className="size-5 text-primary" />
              {t('share.invite')}
            </h3>
            <SegmentedControl
              label={t('share.inviteRole')}
              value={inviteRole}
              onChange={setInviteRole}
              options={[
                { value: 'editor', label: t('share.role.editor') },
                { value: 'viewer', label: t('share.role.viewer') },
              ]}
            />
            <Button
              variant="secondary"
              loading={busy}
              onClick={() =>
                void run(async () => {
                  const r = await shareApi.invite(trip.id, inviteRole);
                  if (!r.ok) throw new Error(r.reason);
                  await copyText(inviteUrl(r.data.token), t('share.inviteCopied'));
                })
              }
            >
              {t('share.makeInvite')}
            </Button>
            <p className="text-caption text-fg-muted">{t('share.inviteNote')}</p>
          </section>
        )}

        {/* 초대 링크로 들어온 사람 — 소유자가 허용해야 멤버 (사용자 요청 2026-10-24) */}
        {mode === 'invite' && myRole === 'owner' && requests.length > 0 && (
          <section
            aria-label={t('share.requests')}
            className="flex flex-col gap-2 rounded-card bg-primary-weak/50 p-3"
          >
            <h3 className="text-body-2 font-semibold">
              {t('share.requestsTitle', { n: requests.length })}
            </h3>
            <ul className="flex flex-col gap-2">
              {requests.map((r) => (
                <li key={r.userId} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 text-body-2 font-medium">
                    {r.nickname}
                    <span className="ml-1 text-caption text-fg-muted">
                      · {t(`share.role.${r.role}`)}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    onClick={() =>
                      void runWithToast(
                        () => shareApi.approve(trip.id, r.userId, r.role),
                        t('share.approveFailed'),
                      ).then((res) => {
                        if (!res?.ok) return;
                        setRequests((list) => list.filter((x) => x.userId !== r.userId));
                        setMembers((list) => [
                          ...(list ?? []),
                          { userId: r.userId, nickname: r.nickname, role: r.role, me: false },
                        ]);
                        toast(t('share.approved', { name: r.nickname }));
                      })
                    }
                  >
                    {t('share.approve')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void runWithToast(
                        () => shareApi.reject(trip.id, r.userId),
                        t('share.rejectFailed'),
                      ).then((res) => {
                        if (res?.ok)
                          setRequests((list) => list.filter((x) => x.userId !== r.userId));
                      })
                    }
                  >
                    {t('share.reject')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {mode === 'invite' && loggedIn && members && members.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-body-2 font-semibold text-fg-sub">
              <Users aria-hidden="true" className="size-4" />
              {t('share.members', { n: members.length })}
            </h3>
            <ul className="flex flex-col divide-y divide-line">
              {members.map((m) => (
                <li key={m.userId} className="flex min-h-12 items-center gap-2">
                  <span className="flex-1 text-body-2">
                    {m.nickname}
                    {m.me && ` (${t('share.me')})`}
                  </span>
                  {myRole === 'owner' && m.role !== 'owner' ? (
                    <>
                      <SegmentedControl
                        label={t('share.inviteRole')}
                        value={m.role}
                        onChange={(role) =>
                          void runWithToast(
                            () => shareApi.setRole(trip.id, m.userId, role),
                            t('share.roleFailed'),
                          ).then((r) => {
                            if (r?.ok)
                              setMembers((list) =>
                                (list ?? []).map((x) =>
                                  x.userId === m.userId ? { ...x, role } : x,
                                ),
                              );
                          })
                        }
                        options={[
                          { value: 'editor', label: t('share.role.editor') },
                          { value: 'viewer', label: t('share.role.viewer') },
                        ]}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void (async () => {
                            const sure = await confirmAction({
                              title: t('share.removeMember'),
                              message: t('share.removeAsk', { name: m.nickname }),
                              ok: t('share.removeMember'),
                              danger: true,
                            });
                            if (!sure) return;
                            const r = await runWithToast(
                              () => shareApi.remove(trip.id, m.userId),
                              t('share.removeFailed'),
                            );
                            if (r?.ok)
                              setMembers((list) =>
                                (list ?? []).filter((x) => x.userId !== m.userId),
                              );
                          })()
                        }
                      >
                        {t('share.removeMember')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="text-caption text-fg-muted">
                        {t(`share.role.${m.role}`)}
                      </span>
                      {m.me && m.role !== 'owner' && (
                        <Button size="sm" variant="ghost" onClick={() => void leave(m.userId)}>
                          {t('share.leave')}
                        </Button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </BottomSheet>
  );
}

function Tile({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-card bg-bg-subtle py-3 text-caption font-semibold"
    >
      <span aria-hidden="true" className="text-primary [&>svg]:size-6">
        {icon}
      </span>
      {label}
    </button>
  );
}

const EXPIRY_HINT = 'tp-share-expiry-hint';

/** 링크 기한 고르기 + 지금 상태 한 줄 (docs/35 B11). 예전 기한 없는 링크에는 안내를 한 번 */
function ExpiryPicker({
  value,
  until,
  onChange,
}: {
  value: ShareExpiry;
  until: string | null;
  onChange: (next: ShareExpiry) => void;
}) {
  const { t } = useTranslation();
  const [hint] = useState(() => {
    if (value !== 'none' || until !== null) return false;
    try {
      if (localStorage.getItem(EXPIRY_HINT)) return false;
      localStorage.setItem(EXPIRY_HINT, '1');
    } catch {
      // 저장 못 하면 이번에만 보인다
    }
    return true;
  });
  return (
    <div className="flex flex-col gap-1.5">
      <SegmentedControl
        label={t('share.expiry.label')}
        value={value}
        onChange={onChange}
        // "여행 끝날 때까지"가 길어 360px에서 두 줄 두 칸으로
        className="grid-flow-row grid-cols-2"
        options={(['trip', 'd7', 'd30', 'none'] as const).map((v) => ({
          value: v,
          label: t(`share.expiry.${v}`),
        }))}
      />
      {until !== null || value === 'none' ? (
        <p className="text-caption text-fg-muted">
          {until
            ? t('share.expiry.until', { date: formatMonthDay(until) })
            : t('share.expiry.noLimit')}
        </p>
      ) : null}
      {hint && (
        <p className="text-caption whitespace-pre-line text-primary">{t('share.expiry.hint')}</p>
      )}
    </div>
  );
}
