import { useEffect, useState } from 'react';
import { useAuth } from '../../data/authStore';
import { tripRepo } from '../../data/repositories/tripRepo';
import { chooseAccountData, foreignOwner, syncNow, useSync } from '../../data/sync/syncEngine';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, Button, confirmAction } from '../../shared/ui';

/**
 * 첫 로그인(또는 다른 계정으로 로그인) 때 이 기기에 여행이 있으면 묻는다 (docs/09 §6.3).
 * 고르기 전에는 동기화하지 않는다 — 닫으면 다음 실행 때 다시 물음
 */
export function AccountChoiceSheet() {
  const { t } = useTranslation();
  const choiceFor = useSync((s) => s.choiceFor);
  const nickname = useAuth((s) => s.me?.nickname ?? '');
  const [open, setOpen] = useState(false);
  const [trips, setTrips] = useState(0);
  const [busy, setBusy] = useState(false);
  // 다른 계정에서 받은 여행이면 사본으로 올린다고 알린다 (2026-12-30)
  const [foreign, setForeign] = useState(false);

  useEffect(() => {
    if (!choiceFor) return;
    // DB는 저장소(repository)로만 (CLAUDE.md)
    void Promise.all([tripRepo.listActive(), foreignOwner(choiceFor)]).then(([list, prev]) => {
      setTrips(list.length);
      setForeign(prev !== null);
      setOpen(true);
    });
  }, [choiceFor]);

  async function choose(mode: 'upload' | 'replace') {
    if (!choiceFor) return;
    const userId = choiceFor;
    // 앞 사람의 사진·문서·개인정보는 여행 표와 따로 있다 — 사진은 이 기기에만 있을 수 있어 꼭 묻는다
    let files = false;
    if (mode === 'replace') {
      const left = await (await import('../../data/wipeDevice')).leftovers();
      if (left.photos || left.other)
        files = await confirmAction({
          title: t('syncChoice.filesTitle'),
          message: [
            left.photos && t('account.wipePhotos', { n: left.photos }),
            t('syncChoice.filesDesc'),
          ]
            .filter(Boolean)
            .join('\n'),
          ok: t('syncChoice.filesOk'),
          cancel: t('syncChoice.filesKeep'),
          danger: true,
        });
    }
    setBusy(true);
    const done = await runWithToast(async () => {
      if (files) await (await import('../../data/wipeDevice')).wipeFiles();
      await chooseAccountData(userId, mode);
      return true;
    }, t('common.failed'));
    setBusy(false);
    if (!done) return;
    useSync.setState({ choiceFor: null });
    setOpen(false);
    void syncNow();
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={setOpen}
      title={t('syncChoice.title')}
      description={t('syncChoice.desc', { name: nickname, n: trips })}
      footer={
        <div className="flex flex-col gap-2">
          <Button size="lg" fullWidth loading={busy} onClick={() => void choose('upload')}>
            {t('syncChoice.upload', { n: trips })}
          </Button>
          <Button
            size="lg"
            fullWidth
            variant="ghost"
            disabled={busy}
            onClick={() => void choose('replace')}
          >
            {t('syncChoice.replace')}
          </Button>
        </div>
      }
    >
      <p className="text-caption whitespace-pre-line text-fg-muted">
        {t('syncChoice.note')}
        {foreign && `\n${t('syncChoice.copy')}`}
      </p>
    </BottomSheet>
  );
}
