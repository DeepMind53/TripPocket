import type { Trip } from '@trippocket/shared';
import { IdCard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { usePassportExpiry } from '../../data/passportExpiry';
import { passportCheck } from '../../domain/passportCheck';
import { useTranslation } from '../../i18n';
import { useSettings } from '../../data/settingsStore';

const ASKED = 'tp-passport-ask';

/**
 * 여권 기간이 모자라면 한 줄 경고 (실험실 "여권 만료 경고", docs/35 B2) — 홈·여행 일정·새 여행.
 * 만료일을 안 적었으면 해외 여행에 한해 한 번만 "적으면 알려 드려요". 계산은 기기 안에서만
 */
export function PassportBanner({
  trip,
}: {
  trip: Pick<Trip, 'destinations' | 'endDate'> & {
    id?: string | undefined;
    undated?: boolean | undefined;
  };
}) {
  const { t } = useTranslation();
  const on = useSettings((st) => st.passportWarn);
  const expiry = usePassportExpiry((s) => s.value);
  const check = on && !trip.undated ? passportCheck(trip, expiry) : null;
  // 묻는 안내는 이 기기에서 한 번만
  const [ask] = useState(() => {
    try {
      if (localStorage.getItem(ASKED)) return false;
      return true;
    } catch {
      return false;
    }
  });
  const asking = check?.kind === 'ask' && ask;
  useEffect(() => {
    if (!asking) return;
    try {
      localStorage.setItem(ASKED, '1');
    } catch {
      // 못 적으면 다음에 한 번 더
    }
  }, [asking]);
  if (!check || (check.kind === 'ask' && !ask)) return null;
  const go = trip.id ? (
    <Link to={`/trips/${trip.id}/essentials`} className="shrink-0 font-semibold text-primary">
      {t('passportWarn.go')}
    </Link>
  ) : null;
  return (
    <p
      role={check.kind === 'short' ? 'alert' : undefined}
      className={
        check.kind === 'short'
          ? 'flex items-start gap-2 rounded-btn bg-warning/10 px-3 py-2 text-caption text-fg'
          : 'flex items-start gap-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub'
      }
    >
      <IdCard
        aria-hidden="true"
        className={
          check.kind === 'short' ? 'mt-0.5 size-4 shrink-0 text-warning' : 'mt-0.5 size-4 shrink-0'
        }
      />
      <span className="min-w-0 flex-1 whitespace-pre-line">
        {check.kind === 'short'
          ? t('passportWarn.short', { date: check.until.replaceAll('-', '.') })
          : t('passportWarn.ask')}
      </span>
      {go}
    </p>
  );
}
