import { CloudOff } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Button, EmptyState } from '../../shared/ui';

/** 링크로 들어왔는데 서버에 닿지 않을 때 — "꺼진 링크"로 보이지 않게 따로 (2026-12-28) */
export function OfflineRetry({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      asPageTitle
      icon={CloudOff}
      title={t('share.offlineTitle')}
      action={<Button onClick={onRetry}>{t('offline.retry')}</Button>}
    />
  );
}
