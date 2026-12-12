import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { adminApi, type JoinRequest, type ManagedUser } from '../../data/api/admin';
import { useAuth } from '../../data/authStore';
import { useTranslation } from '../../i18n';
import { X, Lock, MessageSquare } from 'lucide-react';
import { UserMessagesSheet } from './UserMessagesSheet';
import { isoLocalDate } from '../common/isoDate';
import { Button, EmptyState, IconButton, Spinner, TopBar, toast } from '../../shared/ui';
import { confirmAction } from '../../shared/ui/confirmStore';

type Data = { requests: JoinRequest[]; users: ManagedUser[] };

/** 사용자 관리 (관리자만): 가입 요청 승인·거절, 사용 중지·다시 허용·삭제, 메시지, 관찰 켜기·끄기 (ADR-0015) */
export function AdminUsersPage() {
  const { t } = useTranslation();
  const isAdmin = useAuth((s) => s.me?.isAdmin === true);
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [messageTo, setMessageTo] = useState<{ id: string; nickname: string } | null>(null);

  const load = useCallback(
    () => adminApi.list().then((res) => setData(res.ok ? res.data : null)),
    [],
  );
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  async function act(key: string, run: () => ReturnType<typeof adminApi.approve>, done: string) {
    setBusy(key);
    const res = await run();
    setBusy(null);
    toast(res.ok ? done : t('admin.failed'));
    if (res.ok) await load();
  }

  const shell = (body: ReactNode) => (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('admin.title')} backTo="/me" />
      <div className="flex flex-col gap-6 px-5 pt-2">{body}</div>
    </div>
  );
  if (!isAdmin) return shell(<EmptyState icon={Lock} title={t('admin.onlyAdmin')} />);
  if (data === undefined) return shell(<Spinner />);
  if (data === null) return shell(<p className="text-body-2 text-fg-sub">{t('admin.offline')}</p>);

  const pending = data.requests.filter((r) => r.status === 'pending');
  const rejected = data.requests.filter((r) => r.status === 'rejected');
  const provider = (p: string) => t(`login.name.${p}` as 'login.name.kakao');
  const date = (iso: string) => isoLocalDate(iso).replaceAll('-', '.');

  return shell(
    <>
      <p className="text-caption text-fg-muted">{t('admin.desc')}</p>
      <Section title={t('admin.pending', { n: pending.length })}>
        {pending.length === 0 ? (
          <Empty text={t('admin.noPending')} />
        ) : (
          pending.map((r) => (
            <Row
              key={r.id}
              name={r.nickname}
              sub={t('admin.requestedAt', {
                provider: provider(r.provider),
                date: date(r.requestedAt),
              })}
              note={r.note}
            >
              <Button
                size="sm"
                variant="secondary"
                disabled={busy !== null}
                onClick={() => void act(r.id, () => adminApi.reject(r.id), t('admin.rejected'))}
              >
                {t('admin.reject')}
              </Button>
              <Button
                size="sm"
                loading={busy === r.id}
                disabled={busy !== null}
                onClick={() => void act(r.id, () => adminApi.approve(r.id), t('admin.approved'))}
              >
                {t('admin.approve')}
              </Button>
            </Row>
          ))
        )}
      </Section>

      <Section title={t('admin.users', { n: data.users.length })}>
        {data.users.map((u) => (
          <Row
            key={u.id}
            name={u.nickname}
            sub={[
              u.providers.map(provider).join(' · '),
              u.observed ? t('admin.observedBadge') : '',
              u.isAdmin
                ? t('admin.adminBadge')
                : u.status === 'disabled'
                  ? t('admin.disabledBadge')
                  : u.lastSeenAt
                    ? t('admin.lastSeen', { date: date(u.lastSeenAt) })
                    : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            {/* 메시지 보내기 (2026-12-12): 받은 사람은 앱을 열 때 창으로 본다 */}
            {!u.isAdmin && (
              <IconButton
                label={t('admin.messageTo', { name: u.nickname })}
                icon={<MessageSquare />}
                disabled={busy !== null}
                onClick={() => setMessageTo({ id: u.id, nickname: u.nickname })}
              />
            )}
            {/* 관찰 (ADR-0015): 끄면 모은 기록을 지우므로 한 번 더 묻는다 */}
            {!u.isAdmin && (
              <Button
                size="sm"
                variant={u.observed ? 'secondary' : 'ghost'}
                loading={busy === `o:${u.id}`}
                disabled={busy !== null}
                onClick={() =>
                  void (async () => {
                    if (
                      u.observed &&
                      !(await confirmAction({
                        title: t('admin.observeOffTitle', { name: u.nickname }),
                        message: t('admin.observeOffConfirm'),
                        ok: t('admin.unobserve'),
                        danger: true,
                      }))
                    )
                      return;
                    await act(
                      `o:${u.id}`,
                      () => adminApi.observe(u.id, !u.observed),
                      t(u.observed ? 'admin.observeOff' : 'admin.observeOn'),
                    );
                  })()
                }
              >
                {t(u.observed ? 'admin.unobserve' : 'admin.observe')}
              </Button>
            )}
            {!u.isAdmin &&
              (u.status === 'disabled' ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === u.id}
                    disabled={busy !== null}
                    onClick={() => void act(u.id, () => adminApi.enable(u.id), t('admin.enabled'))}
                  >
                    {t('admin.enable')}
                  </Button>
                  {/* 삭제 (2026-12-12): 사용 중지된 사람만, 되돌릴 수 없어 한 번 더 묻는다 */}
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === `d:${u.id}`}
                    disabled={busy !== null}
                    onClick={() =>
                      void (async () => {
                        if (
                          !(await confirmAction({
                            title: t('admin.removeTitle', { name: u.nickname }),
                            message: t('admin.removeConfirm'),
                            ok: t('admin.remove'),
                            danger: true,
                          }))
                        )
                          return;
                        await act(`d:${u.id}`, () => adminApi.removeUser(u.id), t('admin.removed'));
                      })()
                    }
                  >
                    {t('admin.remove')}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={busy === u.id}
                  disabled={busy !== null}
                  onClick={() => void act(u.id, () => adminApi.disable(u.id), t('admin.disabled'))}
                >
                  {t('admin.disable')}
                </Button>
              ))}
          </Row>
        ))}
      </Section>

      {rejected.length > 0 && (
        <Section title={t('admin.rejectedList', { n: rejected.length })}>
          {rejected.map((r) => (
            <Row key={r.id} name={r.nickname} sub={provider(r.provider)}>
              <Button
                size="sm"
                variant="secondary"
                loading={busy === r.id}
                disabled={busy !== null}
                onClick={() => void act(r.id, () => adminApi.approve(r.id), t('admin.approved'))}
              >
                {t('admin.approve')}
              </Button>
              {/* 거절한 요청 지우기 (사용자 요청 2026-11-03) */}
              <IconButton
                label={t('admin.removeRequest', { name: r.nickname })}
                icon={<X />}
                disabled={busy !== null}
                onClick={() =>
                  void act(r.id, () => adminApi.remove(r.id), t('admin.requestRemoved'))
                }
              />
            </Row>
          ))}
        </Section>
      )}
      {messageTo && <UserMessagesSheet user={messageTo} onClose={() => setMessageTo(null)} />}
    </>,
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-caption font-medium text-fg-muted">{title}</h2>
      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line">
        {children}
      </ul>
    </section>
  );
}

function Row({
  name,
  sub,
  note,
  children,
}: {
  name: string;
  sub: string;
  /** 가입 요청에 남긴 말 (누구인지) */
  note?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <li className="flex min-h-14 items-center gap-2 bg-surface px-4 py-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body-2 font-medium">{name}</span>
        {sub && <span className="truncate text-caption text-fg-muted">{sub}</span>}
        {note && (
          <span className="mt-0.5 rounded-btn bg-bg-subtle px-2 py-1 text-caption whitespace-pre-line text-fg-sub">
            {note}
          </span>
        )}
      </span>
      {children}
    </li>
  );
}

function Empty({ text }: { text: string }) {
  return <li className="bg-surface px-4 py-4 text-body-2 text-fg-sub">{text}</li>;
}
