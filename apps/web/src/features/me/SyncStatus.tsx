import { useAuth } from '../../data/authStore';
import { useSync } from '../../data/sync/syncStore';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { useSettings } from '../../data/settingsStore';

/** 마이 제목 줄의 동기화 상태: "동기화됨" / "올릴 변경 3개" / "서버에 연결할 수 없어요" */
export function SyncStatus() {
  const { t } = useTranslation();
  const loggedIn = useAuth((s) => s.status === 'user');
  // 필요한 값만 구독 (동기화 스토어의 다른 값이 바뀔 때 다시 그리지 않게)
  const state = useSync((s) => s.state);
  const pending = useSync((s) => s.pending);
  const rejected = useSync((s) => s.rejected);
  // 실험실 "동기화 상태" (docs/35 B4): 안 올린 변경 [지금 올리기], 서버가 받지 않은 변경 수
  const lineOn = useSettings((st) => st.syncLine);
  const syncNow = () => void import('../../data/sync/syncEngine').then((m) => m.syncNow());
  if (!loggedIn) return null;
  const text =
    state === 'syncing'
      ? t('sync.syncing')
      : state === 'offline'
        ? t('sync.offline')
        : state === 'error'
          ? t('sync.error')
          : pending > 0
            ? lineOn
              ? t('syncLine.pending', { n: pending })
              : t('sync.pending', { n: pending })
            : t('sync.done');
  return (
    <span
      role="status"
      className="flex max-w-[15rem] flex-wrap items-center justify-end gap-1 text-caption text-fg-sub"
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-2 shrink-0 rounded-full',
          state === 'idle' && pending === 0
            ? 'bg-success'
            : state === 'syncing'
              ? 'bg-primary'
              : 'bg-warning',
        )}
      />
      {text}
      {(state === 'offline' || state === 'error') && (
        <button type="button" onClick={syncNow} className="ml-1 font-semibold text-primary">
          {t('sync.retry')}
        </button>
      )}
      {lineOn && state === 'idle' && pending > 0 && (
        <button type="button" onClick={syncNow} className="ml-1 font-semibold text-primary">
          {t('syncLine.push')}
        </button>
      )}
      {lineOn && rejected > 0 && (
        <span className="basis-full text-right text-warning">
          {t('syncLine.rejected', { n: rejected })}
        </span>
      )}
    </span>
  );
}
