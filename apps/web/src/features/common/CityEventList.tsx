import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EventView } from './eventView';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';

/** 도시 축제·행사 목록 (실험실 cityEvents): 이름 · 기간 · 설명 · 공식 안내 */
export function CityEventList({
  events,
  cityName,
  actions,
}: {
  events: readonly EventView[];
  /** 여러 도시를 함께 보여 줄 때 이 행사의 도시 이름 (한 도시면 없음) */
  cityName?: ((e: EventView) => string | undefined) | undefined;
  /** 오른쪽 버튼 — 장소 검색 결과처럼 지도·저장·+ (도시 축제·행사 화면, 2026-12-17 사용자 요청) */
  actions?: ((e: EventView) => ReactNode) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e) => {
        const city = cityName?.(e);
        return (
          <li key={e.id} className="flex items-center gap-1 rounded-card bg-bg-subtle px-3 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-body-2 font-semibold">{e.title}</span>
              <span className="tabular text-micro text-fg-muted">
                {e.from === e.until
                  ? formatMonthDay(e.from)
                  : t('cityEvents.period', {
                      from: formatMonthDay(e.from),
                      until: formatMonthDay(e.until),
                    })}
                {city ? ` · ${city}` : ''}
              </span>
              <span className="text-caption whitespace-pre-line text-fg-sub">{e.desc}</span>
              {e.url && (
                <a
                  href={e.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1 self-start text-caption font-medium text-primary"
                >
                  {t('cityEvents.open')}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              )}
            </span>
            {actions?.(e)}
          </li>
        );
      })}
    </ul>
  );
}
