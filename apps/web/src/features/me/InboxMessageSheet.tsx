import { useEffect, useState } from 'react';
import { messagesApi, type InboxMessage } from '../../data/api/messages';
import { useAuth } from '../../data/authStore';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button, toast } from '../../shared/ui';
import { isoLocalDate } from '../common/isoDate';

/**
 * 관리자가 보낸 메시지 (사용자 요청 2026-12-12): 앱을 열 때 하나씩 창으로.
 * [확인] = 읽음, 답장은 메시지마다 한 번. 닫기만 하면 다음에 열 때 다시 보여 준다.
 * App이 /api/me의 messages 수가 있을 때만 불러온다
 */
export function InboxMessageSheet() {
  const { t } = useTranslation();
  const [list, setList] = useState<InboxMessage[]>([]);
  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void messagesApi.unread().then((r) => r.ok && setList(r.data.messages));
  }, []);

  const current = list[0];
  // 다음 메시지로 (없으면 닫고 마이 표시도 지운다)
  function next() {
    setDraft('');
    setList((l) => l.slice(1));
    if (list.length <= 1) {
      setOpen(false);
      useAuth.setState((s) => (s.me ? { me: { ...s.me, messages: 0 } } : s));
    }
  }

  async function confirm() {
    if (!current || busy) return;
    setBusy(true);
    const r = await messagesApi.read(current.id);
    setBusy(false);
    if (!r.ok) return toast(t('inbox.failed'));
    next();
  }

  async function reply() {
    const body = draft.trim();
    if (!current || !body || busy) return;
    setBusy(true);
    const r = await messagesApi.reply(current.id, body);
    setBusy(false);
    if (!r.ok) return toast(t('inbox.failed'));
    toast(t('inbox.replied'));
    next();
  }

  if (!current) return null;
  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      title={t('inbox.title')}
      description={isoLocalDate(current.createdAt).replaceAll('-', '.')}
      autoFocusInput={false}
      dirty={draft.trim() !== ''}
      footer={
        <Button size="lg" fullWidth loading={busy} onClick={() => void confirm()}>
          {t('inbox.ok')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="rounded-btn bg-bg-subtle px-3 py-2 text-body-2 whitespace-pre-line">
          {current.body}
        </p>
        <textarea
          aria-label={t('inbox.replyLabel')}
          value={draft}
          maxLength={500}
          rows={2}
          placeholder={t('inbox.replyLabel')}
          onChange={(e) => setDraft(e.target.value)}
          className="rounded-btn border border-line bg-bg-subtle px-3 py-2 text-body-2 outline-none focus:border-primary"
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={!draft.trim() || busy}
          onClick={() => void reply()}
        >
          {t('inbox.sendReply')}
        </Button>
        <p className="text-caption text-fg-muted">{t('inbox.replyOnce')}</p>
      </div>
    </BottomSheet>
  );
}
