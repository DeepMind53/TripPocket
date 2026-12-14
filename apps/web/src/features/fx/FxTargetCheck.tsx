import { todayIn } from '@trippocket/shared';
import { useEffect } from 'react';
import { loadFxTargets, saveFxTargets } from '../../data/fxTargets';
import { getFx } from '../../data/services/fxService';
import { fxTargetHit } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';
import { useToastStore } from '../../shared/ui/toastStore';
import { fxTargetLabel, fxUnit } from './fxTargetLabel';

/**
 * 실험실 "환율 목표 알림" (2026-12-14): 앱을 열 때 한 번 오늘 환율을 받아 목표에 닿았으면 알림(하루 한 번).
 * 목표가 있을 때만 불러오는 부품 (app/layouts/AppShell). 그리는 것 없음
 */
export default function FxTargetCheck() {
  const { t } = useTranslation();
  useEffect(() => {
    let alive = true;
    void getFx().then((fx) => {
      if (!alive || !fx) return;
      const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
      const list = loadFxTargets();
      let changed = false;
      for (const target of list) {
        const rate = fx.rates[target.currency];
        if (!rate || target.notified === today) continue;
        const shown = rate * fxUnit(target.currency);
        if (!fxTargetHit(target, shown)) continue;
        target.notified = today;
        changed = true;
        useToastStore.getState().show({
          message: t('labx.fxTargetHit', {
            label: fxTargetLabel(target.currency),
            rate: target.rate.toLocaleString('ko'),
            dir: t(target.below ? 'labx.fxTargetBelow' : 'labx.fxTargetAbove'),
          }),
          duration: 6000,
        });
      }
      if (changed) saveFxTargets(list);
    });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 앱을 열 때 한 번
  return null;
}
