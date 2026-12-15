import {
  CONSULAR_CALL_CENTER,
  EMERGENCY_CHECKED_AT,
  MOFA_SAFETY_URL,
  emergencyFor,
  flagEmoji,
  telHref,
  type LatLng,
} from '@trippocket/shared';
import { ExternalLink, Phone } from 'lucide-react';
import { useLab } from '../../data/labsStore';
import { useSettings } from '../../data/settingsStore';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { countryName } from './countryName';
import { EmbassyContacts } from './EmbassyContacts';
import { LostPassportSteps } from './LostPassportSteps';
import { MySafetyInfo } from './MySafetyInfo';

/**
 * 실험실 "긴급 연락처 카드" (사용자 요청 2026-10-26): 여행 나라의 경찰·구급 번호와 영사안전콜센터.
 * 앱에 들어 있는 자료라 오프라인에서도 보이고, 누르면 바로 전화가 걸린다
 */
export function EmergencySheet({
  open,
  onOpenChange,
  countries,
  near = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 여행 나라 코드 (중복 없이) */
  countries: readonly string[];
  /** 여행지 도시 좌표 — 재외공관을 가까운 순으로 (실험실) */
  near?: readonly LatLng[];
}) {
  const { t } = useTranslation();
  // 설정 "재외공관 연락처" (docs/34 §4.4 K6): 나라마다 한국 공관 주소·전화
  const missions = useSettings((s) => s.embassyContacts);
  const abroad = countries.filter((c) => c !== 'KR');
  // 실험실 "여권 잃었을 때" (2026-12-15): 해외 여행일 때만, 접힌 채로
  const lostPassport = useLab('lostPassportSteps') && abroad.length > 0;
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('emergency.title')}>
      <div className="flex flex-col gap-4">
        <MySafetyInfo />
        {countries.map((code) => {
          const data = emergencyFor(code);
          return (
            <section key={code} className="flex flex-col gap-2">
              <h3 className="text-body-1 font-semibold">
                <span aria-hidden="true">{flagEmoji(code)} </span>
                {countryName(code)}
              </h3>
              {data ? (
                <ul className="grid grid-cols-2 gap-2">
                  {data.lines.map((l) => (
                    <li
                      key={`${l.kind}-${l.number}`}
                      className={l.kind === 'visitor' || l.kind === 'embassy' ? 'col-span-2' : ''}
                    >
                      <a
                        href={telHref(l.number)}
                        className="flex min-h-14 items-center gap-2 rounded-card border border-line bg-surface px-3 py-2"
                      >
                        <Phone aria-hidden="true" className="size-4 shrink-0 text-danger" />
                        <span className="flex min-w-0 flex-col">
                          <span className="text-caption text-fg-sub">
                            {t(`emergency.kind.${l.kind}`)}
                          </span>
                          <span className="tabular text-body-1 font-semibold">{l.number}</span>
                          {l.note && (
                            <span className="text-micro text-fg-muted">
                              {t(`emergency.note.${l.note}`)}
                            </span>
                          )}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-2 text-fg-sub">{t('emergency.unknown')}</p>
              )}
              {missions && open && code !== 'KR' && <EmbassyContacts country={code} near={near} />}
            </section>
          );
        })}
        {lostPassport && <LostPassportSteps />}
        {(abroad.length > 0 || countries.length === 0) && (
          <section className="flex flex-col gap-2">
            <h3 className="text-body-1 font-semibold">{t('emergency.consularTitle')}</h3>
            <a
              href={telHref(CONSULAR_CALL_CENTER)}
              className="flex min-h-14 items-center gap-2 rounded-card bg-primary-weak px-3 py-2"
            >
              <Phone aria-hidden="true" className="size-4 shrink-0 text-primary" />
              <span className="flex min-w-0 flex-col">
                <span className="tabular text-body-1 font-semibold">{CONSULAR_CALL_CENTER}</span>
                <span className="text-micro text-fg-sub">{t('emergency.consularDesc')}</span>
              </span>
            </a>
            <a
              href={MOFA_SAFETY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-caption font-medium text-primary"
            >
              {t('emergency.mofa')}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          </section>
        )}
        <p className="text-micro text-fg-muted">
          {t('emergency.checked', { date: EMERGENCY_CHECKED_AT })}
        </p>
      </div>
    </BottomSheet>
  );
}
