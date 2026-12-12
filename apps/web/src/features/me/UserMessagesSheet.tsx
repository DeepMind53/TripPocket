import { useEffect, useState } from 'react';
import { messageAdminApi, type AdminMessage } from '../../data/api/admin';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button, Spinner, toast } from '../../shared/ui';
import { isoLocalDate } from '../common/isoDate';

const date = (iso: string) => isoLocalDate(iso).replaceAll('-', '.');

/**
 * 사용자 관리 → 한 사람에게 메시지 보내기 (사용자 요청 2026-12-12).
 * 받은 사람은 앱을 열 때 창으로 본다. 아래에 보낸 글·읽음·답장 (90일 보관)
 */
export function UserMessagesSheet({
  user,
  onClose,
}: {
  user: { id: string; nickname: string };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<AdminMessage[] | null>(null);

  useEffect(() => {
    void messageAdminApi.list(user.id).then((r) => setList(r.ok ? r.data.messages : []));
  }, [user.id]);

  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    const r = await messageAdminApi.send(user.id, body);
    setBusy(false);
    if (!r.ok) return toast(t('admin.failed'));
    toast(t('admin.messageSent'));
    setDraft('');
    setList((l) => [r.data.message, ...(l ?? [])]);
  }

  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('admin.messageTitle', { name: user.nickname })}
      description={t('admin.messageDesc')}
      dirty={draft.trim() !== ''}
    >
      <div className="flex flex-col gap-3 pb-2">
        <textarea
          aria-label={t('admin.messageLabel')}
          value={draft}
          maxLength={500}
          rows={3}
          placeholder={t('admin.messageLabel')}
          onChange={(e) => setDraft(e.target.value)}
          className="rounded-btn border border-line bg-bg-subtle px-3 py-2 text-body-2 outline-none focus:border-primary"
        />
        <Button loading={busy} disabled={!draft.trim()} onClick={() => void send()}>
          {t('admin.messageSend')}
        </Button>
        {list === null ? (
          <Spinner />
        ) : (
          list.length > 0 && (
            <ul className="flex flex-col divide-y divide-line">
              {list.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 py-2">
                  <p className="text-body-2 whitespace-pre-line">{m.body}</p>
                  <span className="text-caption text-fg-muted">
                    {date(m.createdAt)} ·{' '}
                    {m.readAt ? t('admin.messageRead') : t('admin.messageUnread')}
                  </span>
                  {m.reply && (
                    <p className="rounded-btn bg-primary-weak px-3 py-2 text-caption whitespace-pre-line">
                      <strong className="text-primary">{t('admin.messageReply')}</strong> {m.reply}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </BottomSheet>
  );
}
