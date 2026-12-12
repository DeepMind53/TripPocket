import type { AirportNow } from '@trippocket/shared';
import { groupGates } from '../../domain/airportNow';
import { useTranslation } from '../../i18n';

/**
 * 공항 정보 카드 아래 "지금" 줄 (실험실 airportNow, docs/33 §2.1 K1).
 * 공항공사가 준 값과 출처만 — 혼잡도 단계 말(원활·보통·혼잡·매우혼잡)도 공사 정의 그대로, 우리 판단 문구는 없다
 */
export function AirportNowLines({ now }: { now: AirportNow }) {
  const { t } = useTranslation();
  const lines: { key: string; text: string; strong?: boolean }[] = [];
  const d = now.desk;
  if (d) {
    const parts = [
      d.terminal,
      d.counter && t('flightAirport.counter', { v: d.counter }),
      d.gate && t('flightAirport.gate', { v: d.gate }),
    ].filter(Boolean);
    if (parts.length)
      lines.push({ key: 'desk', text: t('airportNow.desk', { v: parts.join(' · ') }) });
  }
  for (const q of now.terminals ?? []) {
    lines.push({
      key: `q-${q.terminal}`,
      strong: true,
      text: q.at
        ? t('airportNow.queueAt', { terminal: q.terminal, at: q.at })
        : t('airportNow.queue', { terminal: q.terminal }),
    });
    lines.push({
      key: `g-${q.terminal}`,
      text: groupGates(q.gates)
        .map((g) => t('airportNow.gate', { n: g.gate, min: g.waitMin, people: g.waitPeople }))
        .join(' · '),
    });
  }
  const p = now.processTime;
  if (p)
    lines.push({
      key: 'proc',
      text: [t('airportNow.process', { min: p.totalMin }), p.at && t('airportNow.at', { at: p.at })]
        .filter(Boolean)
        .join(' · '),
    });
  const c = now.congestion;
  if (c)
    lines.push({
      key: 'cong',
      text: [
        t('airportNow.congestion', { level: t(`airportNow.level.${c.level}`) }),
        c.at && t('airportNow.at', { at: c.at }),
      ]
        .filter(Boolean)
        .join(' · '),
    });
  if (lines.length === 0) return null;
  const source = now.airport === 'ICN' ? t('airportNow.srcIcn') : t('airportNow.srcKac');
  return (
    <div className="mt-1 flex flex-col gap-0.5 text-caption">
      {lines.map((l) => (
        <p
          key={l.key}
          className={l.strong ? 'tabular font-medium text-fg-sub' : 'tabular text-fg-sub'}
        >
          {l.text}
        </p>
      ))}
      <p className="text-micro text-fg-muted">{source}</p>
    </div>
  );
}
