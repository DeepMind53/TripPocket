import { TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useRouteError } from 'react-router';
import { useTranslation } from '../i18n';
import { countUse } from '../shared/lib/usageCount';
import { Button, EmptyState } from '../shared/ui';
import { shouldAutoReload } from './autoReload';

/**
 * 화면을 그리다 오류가 나면 흰 화면 대신 보이는 화면 (2026-12-16 점검 Q3).
 * 한 번은 저절로 새로고침, 그래도 나면 [다시 시도]·[홈으로]
 */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  const [reloading] = useState(() => shouldAutoReload(Date.now(), sessionStorage));

  useEffect(() => {
    if (import.meta.env.DEV) console.error(error);
    if (reloading) {
      window.location.reload();
      return;
    }
    countUse('error.screen');
    // 첫 그리기 한 번만 — 다시 그릴 때 또 새로고침·집계하지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (reloading) return null;
  return (
    <main className="mx-auto min-h-dvh max-w-[560px] pt-16">
      <EmptyState
        asPageTitle
        icon={TriangleAlert}
        title={t('notFound.errorTitle')}
        description={t('notFound.errorDesc')}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {t('notFound.retry')}
            </Button>
            <Link
              to="/"
              reloadDocument
              className="inline-flex h-11 items-center rounded-btn bg-primary px-4 font-semibold text-on-primary"
            >
              {t('common.goHome')}
            </Link>
          </div>
        }
      />
    </main>
  );
}
