import { LogOut, MonitorSmartphone, Pencil, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  deleteAccount,
  listSessions,
  logout,
  refreshMe,
  revokeSession,
  useAuth,
  type DeviceSession,
} from '../../data/authStore';
import { isoLocalDate } from '../common/isoDate';
import { ServerOfflineNotice } from '../common/ServerOfflineNotice';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { cn } from '../../shared/lib/cn';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { BottomSheet, Button, RadioList, confirmAction, toast } from '../../shared/ui';
import { NicknameSheet } from './NicknameSheet';
import { reviewsApi, type PointHistory } from '../../data/api/reviews';

/** 마이 위쪽 계정 칸: 로그인 전 = 안내·로그인 버튼, 로그인 후 = 닉네임·기기·로그아웃·탈퇴 */
export function AccountCard() {
  const { t } = useTranslation();
  const status = useAuth((s) => s.status);
  const me = useAuth((s) => s.me);
  const [sheet, setSheet] = useRouteSheet('account');
  const [nicknameOpen, setNicknameOpen] = useRouteSheet('nickname');
  const [kind, setKind] = useState<'devices' | 'logout' | 'delete' | 'points'>('devices');
  const [points, setPoints] = useState<PointHistory | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [wipe, setWipe] = useState<'keep' | 'wipe'>('keep');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'unknown') void refreshMe();
  }, [status]);

  /** 기기를 비우기 전: 서버에 없는 것이 남았으면 한 번 더 묻는다 (2026-12-28 사용자 승인) */
  const confirmWipe = async () => {
    const unsaved = await import('../../data/unsaved');
    // 탈퇴하면 서버 것도 지워지니 올리지 않고 이 기기에만 있는 사진만 센다
    const left =
      kind === 'delete'
        ? { ...(await unsaved.countUnsaved()), changes: 0 }
        : await unsaved.saveThenCount();
    if (!left.changes && !left.photos) return true;
    return confirmAction({
      title: t('account.wipeTitle'),
      message: [
        left.changes && t('account.wipeChanges', { n: left.changes }),
        left.photos && t('account.wipePhotos', { n: left.photos }),
        t('account.wipeLost'),
      ]
        .filter(Boolean)
        .join('\n'),
      ok: t(kind === 'delete' ? 'account.deleteConfirm' : 'account.wipeOk'),
      danger: true,
    });
  };

  const open = (k: typeof kind) => {
    setKind(k);
    setWipe('keep');
    if (k === 'devices')
      void runWithToast(async () => {
        const list = await listSessions();
        if (!list) throw new Error('offline');
        return list;
      }, t('account.loadFailed')).then((list) => list && setSessions(list));
    if (k === 'points')
      void runWithToast(() => reviewsApi.points(), t('account.loadFailed')).then((r) => {
        if (!r?.ok) return;
        setPoints(r.data);
        const cur = useAuth.getState().me;
        if (cur) useAuth.setState({ me: { ...cur, points: r.data.balance } });
      });
    setSheet(true);
  };

  if (status !== 'user' || !me)
    return (
      <section>
        <ServerOfflineNotice band />
      </section>
    );

  return (
    <section className="flex flex-col gap-3 rounded-card bg-bg-subtle p-4">
      {/* 닉네임 · 로그인 방법 · 포인트를 3칸 같은 너비로 (사용자 요청 2026-11-02, 개인정보는 아래 메뉴로).
          칸마다 넘치면 그 칸 안에서 말줄임 — 한 값이 길어도 다른 칸 위치는 그대로.
          */}
      <div className="grid grid-cols-3 items-center gap-1">
        <button
          type="button"
          onClick={() => setNicknameOpen(true)}
          aria-label={t('nickname.change')}
          title={me.nickname}
          className="flex h-10 min-w-0 items-center justify-center gap-1"
        >
          <span className="truncate text-body-1 font-semibold">{me.nickname}</span>
          <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-fg-muted" />
        </button>
        <span className="flex min-w-0 items-center justify-center gap-1 overflow-hidden">
          {/* 로그인 방법이 여럿이면 첫째만 + 나머지 수 (칸 너비를 넘지 않게) */}
          {me.providers[0] && <ProviderName provider={me.providers[0]} />}
          {me.providers.length > 1 && (
            <span
              title={me.providers
                .slice(1)
                .map((p) => t(`login.name.${p}` as 'login.name.kakao'))
                .join(', ')}
              className="shrink-0 text-caption text-fg-muted"
            >
              +{me.providers.length - 1}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={() => open('points')}
          aria-label={t('points.label', { n: (me.points ?? 0).toLocaleString() })}
          className="tabular flex h-8 min-w-0 items-center justify-center rounded-full bg-primary-weak px-1.5 text-caption font-medium text-primary"
        >
          <span className="truncate">🅟 {(me.points ?? 0).toLocaleString()}P</span>
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button
          size="sm"
          variant="ghost"
          className="px-1 whitespace-nowrap"
          onClick={() => open('devices')}
        >
          <MonitorSmartphone aria-hidden="true" className="size-4 tight:hidden" />
          {t('account.devices')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="px-1 whitespace-nowrap"
          onClick={() => open('logout')}
        >
          <LogOut aria-hidden="true" className="size-4 tight:hidden" />
          {t('account.logout')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="px-1 whitespace-nowrap"
          onClick={() => open('delete')}
        >
          <UserX aria-hidden="true" className="size-4 tight:hidden" />
          {t('account.delete')}
        </Button>
      </div>

      <BottomSheet
        open={sheet}
        onOpenChange={setSheet}
        title={t(`account.${kind}Title` as 'account.devicesTitle')}
        footer={
          kind === 'devices' || kind === 'points' ? undefined : (
            <Button
              size="lg"
              fullWidth
              loading={busy}
              variant={kind === 'delete' ? 'danger' : 'primary'}
              onClick={async () => {
                setBusy(true);
                try {
                  if (wipe === 'wipe' && !(await confirmWipe())) return;
                  if (kind === 'logout') {
                    // 로그아웃하면 로그인 화면으로 바뀌므로(AuthGate) 시트를 먼저 닫는다
                    setSheet(false);
                    await logout(wipe === 'wipe');
                  } else if (!(await deleteAccount(wipe === 'wipe'))) {
                    toast(t('account.failed'));
                    return;
                  }
                  setSheet(false);
                  toast(t(kind === 'logout' ? 'account.loggedOut' : 'account.deleted'));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t(kind === 'logout' ? 'account.logout' : 'account.deleteConfirm')}
            </Button>
          )
        }
      >
        {kind === 'points' && (
          <div className="flex flex-col gap-2 pb-2">
            <p className="text-caption whitespace-pre-line text-fg-muted">{t('points.desc')}</p>
            {points && points.history.length === 0 && (
              <p className="py-3 text-center text-body-2 text-fg-muted">{t('points.empty')}</p>
            )}
            <ul className="flex flex-col divide-y divide-line">
              {(points?.history ?? []).map((h, i) => (
                <li key={i} className="flex items-center gap-2 py-2.5">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body-2">
                      {t(`points.reason.${h.reason}` as 'points.reason.review', {
                        name: h.placeName ?? '',
                      })}
                    </span>
                    <span className="tabular text-caption text-fg-muted">
                      {isoLocalDate(h.createdAt).replaceAll('-', '.')}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'tabular shrink-0 text-body-2 font-semibold',
                      h.delta > 0 ? 'text-primary' : 'text-fg-muted',
                    )}
                  >
                    {h.delta > 0 ? '+' : ''}
                    {h.delta}P
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {kind === 'devices' && (
          <ul className="flex flex-col divide-y divide-line">
            {(sessions ?? []).map((s) => (
              <li key={s.id} className="flex min-h-14 items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-2 font-medium">
                    {deviceName(s.userAgent)}
                  </span>
                  <span className="text-caption text-fg-muted">
                    {s.current ? t('account.thisDevice') : isoLocalDate(s.lastSeenAt)}
                  </span>
                </span>
                {!s.current && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void runWithToast(async () => {
                        const ok = await revokeSession(s.id);
                        return { ok };
                      }, t('account.revokeFailed')).then((r) => {
                        if (r?.ok) setSessions((list) => (list ?? []).filter((x) => x.id !== s.id));
                      })
                    }
                  >
                    {t('account.revoke')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {kind === 'delete' && (
          <div className="mb-4 flex flex-col gap-1">
            <p className="text-body-2 text-fg-sub">{t('account.deleteDesc')}</p>
            {/* 주인이 탈퇴하면 함께 쓰던 여행은 일행에게 (docs/35 A7) */}
            <p className="text-body-2 whitespace-pre-line text-fg-sub">
              {t('account.deleteHandover')}
            </p>
          </div>
        )}
        {(kind === 'logout' || kind === 'delete') && (
          <RadioList
            label={t(kind === 'delete' ? 'account.deleteTitle' : 'account.logoutTitle')}
            value={wipe}
            onChange={setWipe}
            options={[
              {
                value: 'keep',
                label: t('account.keepData'),
                // 탈퇴한 뒤에는 이어 쓸 계정이 없다
                ...(kind === 'logout' ? { description: t('account.keepDataDesc') } : {}),
              },
              {
                value: 'wipe',
                label: t('account.wipeData'),
                description: t('account.wipeDataDesc'),
              },
            ]}
          />
        )}
      </BottomSheet>
      {nicknameOpen && <NicknameSheet open onOpenChange={setNicknameOpen} />}
    </section>
  );
}

/** 구글 로고 글자색 (G 파랑 · o 빨강 · o 노랑 · g 파랑 · l 초록 · e 빨강) */
const GOOGLE_COLORS = ['#4285F4', '#EA4335', '#FBBC05', '#4285F4', '#34A853', '#EA4335'];

/** 로그인 방법 이름을 그 회사 로고 색으로. 카카오는 노란 바탕(글자만 노랑이면 안 읽혀서) */
function ProviderName({ provider }: { provider: string }) {
  const { t } = useTranslation();
  if (provider === 'google')
    return (
      <span aria-label="Google" className="truncate text-caption font-semibold whitespace-nowrap">
        {[...'Google'].map((ch, i) => (
          <span key={i} aria-hidden="true" style={{ color: GOOGLE_COLORS[i] }}>
            {ch}
          </span>
        ))}
      </span>
    );
  if (provider === 'kakao')
    return (
      <span className="truncate rounded-full bg-[#FEE500] px-2 py-0.5 text-caption font-semibold text-[#191919]">
        {t('login.name.kakao')}
      </span>
    );
  if (provider === 'naver')
    return (
      <span className="text-caption font-semibold text-[#03C75A]">{t('login.name.naver')}</span>
    );
  return <span className="text-caption text-fg-muted">{provider}</span>;
}

/** 브라우저 정보 → "아이폰 · Safari" 정도로 */
function deviceName(ua: string): string {
  const os = /iPhone|iPad/.test(ua)
    ? 'iPhone'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac/.test(ua)
          ? 'Mac'
          : '';
  const browser = /SamsungBrowser/.test(ua)
    ? 'Samsung'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : /Firefox\//.test(ua)
            ? 'Firefox'
            : '';
  return [os, browser].filter(Boolean).join(' · ') || ua.slice(0, 30) || '?';
}
