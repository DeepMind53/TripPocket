import { useEffect } from 'react';
import { useTranslation } from '../../i18n';
import { toast } from '../../shared/ui';

/**
 * 홈을 열 때 끝난 여행이 있으면 기기에 백업을 하나 남기고 알린다 (docs/35 B20).
 * 백업 형식·검사(zod)는 첫 화면에 싣지 않으려고 화면을 그린 뒤 불러온다
 */
export function AutoTripBackup() {
  const { t } = useTranslation();
  useEffect(() => {
    let alive = true;
    void import('../../data/services/autoTripBackup')
      .then((m) => m.autoBackupEndedTrips())
      .then((title) => {
        if (alive && title) toast(t('backup.autoSaved', { trip: title }));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [t]);
  return null;
}
