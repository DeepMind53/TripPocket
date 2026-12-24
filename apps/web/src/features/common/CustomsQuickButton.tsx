import { todayIn, type Trip } from '@trippocket/shared';
import { PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { ENTRY_CUSTOMS, RETURN_CUSTOMS } from '../../data/customs.data';
import { useSettings } from '../../data/settingsStore';
import { customsPhase, entryRegions } from '../../domain/customsRules';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { CustomsCard } from '../home/CustomsCard';

/**
 * 빠른 메뉴 "면세·검역" (실험실 customsCheck, 2026-12-23 사용자 요청 — 홈은 출발·귀국 무렵에만 떠서 언제든 보게).
 * 해외 여행에서만. 귀국 무렵이면 한국 귀국 기준을 먼저
 */
export function CustomsQuickButton({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const on = useSettings((s) => s.customsCheck);
  const [open, setOpen] = useState(false);
  if (!on || !trip.destinations.some((d) => d.countryCode && d.countryCode !== 'KR')) return null;
  const regions = entryRegions(trip, new Set(Object.keys(ENTRY_CUSTOMS)));
  const entry = regions.map((key) => <CustomsCard key={key} region={ENTRY_CUSTOMS[key]!} entry />);
  const back = <CustomsCard key="KR" region={RETURN_CUSTOMS} entry={false} />;
  const returning = customsPhase(trip, todayIn(trip.timezone)) === 'return';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-12 items-center gap-2 rounded-card bg-bg-subtle px-3 text-left"
      >
        <PackageCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span className="flex-1 text-body-2 font-semibold">{t('customs.menu')}</span>
      </button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={t('customs.menu')}
        autoFocusInput={false}
      >
        <div className="flex flex-col gap-3 pb-2">
          {returning ? [back, ...entry] : [...entry, back]}
        </div>
      </BottomSheet>
    </>
  );
}
