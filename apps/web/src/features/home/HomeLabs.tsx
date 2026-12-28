import { todayIn, type Booking, type Trip } from '@trippocket/shared';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { Clock, Download, type LucideIcon } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings } from '../../data/settingsStore';
import { attachmentRepo } from '../../data/repositories/attachmentRepo';
import { vouchersNotSaved } from '../../domain/localInfo';
import { jetLagPlan } from '../../domain/jetLagPlan';
import { hoursAhead } from '../../domain/travelExtras';
import { useTranslation } from '../../i18n';
import { JetLagPlanBox } from './JetLagPlanBox';
import { customsPhase, entryRegions } from '../../domain/customsRules';
import { ENTRY_CUSTOMS, RETURN_CUSTOMS } from '../../data/customs.data';
import { CustomsCard } from './CustomsCard';

/**
 * 홈 여행 카드 아래 도움 줄:
 * - 출발 전 시차 (설정 "일정" — 2026-10-28 실험실에서 정식, Google 여행 참고)
 * - 실험실 "시차 적응" (2026-12-15): 출발 7일 전부터, 시차 4시간 이상이면 잠자는 시각 계획
 * - 실험실 "오프라인 준비" (2026-11-03): 출발 7일 전부터 — 기기에 안 받은 바우처
 *   (오프라인 지도 받기 안내는 뺌, 2026-12-17 사용자 요청)
 */
export function HomeLabs({
  trip,
  bookings,
  ongoing,
}: {
  trip: Trip;
  bookings: readonly Booking[];
  ongoing: boolean;
}) {
  const { t } = useTranslation();
  const today = todayIn(trip.timezone);
  const soon =
    !ongoing &&
    trip.startDate >= today &&
    Date.parse(trip.startDate) - Date.parse(today) <= 7 * 86_400_000;
  // 시차·오프라인 준비는 늘 켜짐 (2026-12-14) — 오프라인 준비는 출발 7일 전부터
  const offlineOn = soon;
  // 시차 적응 계획 (2026-12-15 실험실 → 설정 "준비")
  const jetLagOn = useSettings((s) => s.jetLagPlan);
  // 실험실 "면세·검역 주의" (2026-12-22): 출발 3일 전~첫날 여행지, 마지막 날 전날~마지막 날 한국 귀국
  const customsOn = useSettings((s) => s.customsCheck);
  const phase = customsOn ? customsPhase(trip, today) : null;
  const customs =
    phase === 'return'
      ? [{ key: 'KR', region: RETURN_CUSTOMS }]
      : phase === 'entry'
        ? entryRegions(trip, new Set(Object.keys(ENTRY_CUSTOMS))).map((key) => ({
            key,
            region: ENTRY_CUSTOMS[key]!,
          }))
        : [];
  const docs = useLiveQuery(
    () => (offlineOn ? attachmentRepo.listByTrip(trip.id) : []),
    [offlineOn, trip.id],
  );

  const lines: { icon: LucideIcon; text: string }[] = [];
  const ahead = !ongoing ? hoursAhead(trip.timezone) : null;
  // 국내 여행은 시차 줄이 필요 없다 — "한국과 같은 시간이에요" 숨김 (2026-12-22 사용자 요청)
  const domestic =
    trip.destinations.length > 0 && trip.destinations.every((d) => d.countryCode === 'KR');
  if (ahead !== null && !(domestic && ahead === 0))
    lines.push({
      icon: Clock,
      text:
        ahead === 0
          ? t('labs.jetLagSame')
          : t(ahead > 0 ? 'labs.jetLagAhead' : 'labs.jetLagBehind', { h: Math.abs(ahead) }),
    });
  const plan = jetLagOn && soon && ahead !== null ? jetLagPlan(ahead, trip.startDate) : null;
  if (offlineOn && docs) {
    const n = vouchersNotSaved(
      bookings,
      new Set(docs.filter((d) => d.blob).map((d) => d.bookingId)),
    );
    if (n > 0) lines.push({ icon: Download, text: t('offlineReady.vouchers', { n }) });
  }
  if (!lines.length && customs.length === 0) return null;
  return (
    <ul aria-label={t('labs.homeLabel')} className="flex flex-col gap-1">
      {lines.map((l, i) => (
        <li
          key={`${i}-${l.text}`}
          className="rounded-btn bg-bg-subtle px-3 py-2 text-caption whitespace-pre-line text-fg-sub"
        >
          <InlineIcon icon={l.icon} />
          {l.text}
        </li>
      ))}
      {plan && (
        <li>
          <JetLagPlanBox plan={plan} today={today} />
        </li>
      )}
      {customs.map((c) => (
        <li key={c.key}>
          <CustomsCard region={c.region} entry={phase === 'entry'} foldable />
        </li>
      ))}
    </ul>
  );
}
