import { useEffect } from 'react';
import { autoBackupEndedTrips } from '../../data/services/autoTripBackup';
import { useTranslation } from '../../i18n';
import { toast } from '../../shared/ui';

/** 홈을 열 때 끝난 여행이 있으면 기기에 백업을 하나 남기고 알린다 (docs/35 B20) */
export function AutoTripBackup() {
  const { t } = useTranslation();
  useEffect(() => {
    let alive = true;
    void autoBackupEndedTrips()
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
