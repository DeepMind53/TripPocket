import { telHref, type KoreanMission } from '@trippocket/shared';
import { Phone } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useLongPressCopy } from '../../shared/hooks/useLongPressCopy';

/** 공관 하나: 이름·주소(꾹 누르면 복사)·대표 전화·긴급 전화 (docs/34 §4.4 K6) */
export function MissionCard({ mission: m }: { mission: KoreanMission }) {
  const { t } = useTranslation();
  const holdAddress = useLongPressCopy(m.address || undefined, t('detail.addressCopied'));
  const call = (label: string, number: string, urgent = false) => (
    <a
      href={telHref(number)}
      className="flex min-h-11 items-center gap-1.5 text-caption font-medium text-primary"
    >
      <Phone
        aria-hidden="true"
        className={urgent ? 'size-3.5 shrink-0 text-danger' : 'size-3.5 shrink-0'}
      />
      <span className="text-fg-sub">{label}</span>
      <span className="tabular">{number}</span>
    </a>
  );
  return (
    <li className="flex flex-col rounded-card border border-line bg-surface px-3 pt-2 pb-0.5">
      <span className="text-body-2 font-semibold break-keep">{m.name}</span>
      {m.address && (
        <span
          {...holdAddress}
          className="text-caption break-words text-fg-sub select-none [-webkit-touch-callout:none]"
        >
          {m.address}
        </span>
      )}
      <div className="flex flex-wrap gap-x-4">
        {m.tel && call(t('emergency.missionTel'), m.tel)}
        {m.urgentTel && call(t('emergency.missionUrgent'), m.urgentTel, true)}
      </div>
    </li>
  );
}
