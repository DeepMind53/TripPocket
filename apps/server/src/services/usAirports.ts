import { guardApi, trackApi } from './apiUsage';
import { memo } from './dataGoKr';

/**
 * 미국 공항 지연 (실험실 "usAirportDelay", 2026-12-14): FAA 공항 상태(NAS Status) 전체 목록 — 무료·키 없음.
 * 보내는 것 없음. 5분에 한 번 받아 지연·지상 정지만 골라 앱에 준다 (앱이 예약한 공항 코드로 거른다).
 * 공항 폐쇄(Airport Closures)는 대부분 소형기 이용 제한 같은 운항 공지라 빼고 보여 주지 않는다
 */
const URL = 'https://nasstatus.faa.gov/api/airport-status-information';

export interface UsAirportDelay {
  /** FAA 공항 코드 (대부분 IATA와 같음, 예: SFO) */
  airport: string;
  /** groundStop: 출발 정지, groundDelay: 지상 대기, departure·arrival: 출발·도착 지연 */
  kind: 'groundStop' | 'groundDelay' | 'departure' | 'arrival';
  /** 평균·최대 지연(분) — 알 때만 */
  avgMin?: number;
  maxMin?: number;
  /** 지상 정지 끝 예정 (FAA 원문, 예: "8:00 pm EST") */
  until?: string;
}

/** "1 hour and 5 minutes" · "45 minutes" → 분 */
export function toMinutes(s: string): number | undefined {
  const h = /(\d+)\s*hour/i.exec(s);
  const m = /(\d+)\s*min/i.exec(s);
  if (!h && !m) return undefined;
  return Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0);
}

const tag = (xml: string, name: string) =>
  new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]?.trim() ?? '';

export function parseFaa(xml: string): UsAirportDelay[] {
  const out: UsAirportDelay[] = [];
  for (const [, type] of xml.matchAll(/<Delay_type>([\s\S]*?)<\/Delay_type>/g)) {
    const name = tag(type!, 'Name').toLowerCase();
    if (name.includes('closure')) continue;
    if (name.includes('ground stop')) {
      for (const [, p] of type!.matchAll(/<Program>([\s\S]*?)<\/Program>/g)) {
        const airport = tag(p!, 'ARPT');
        const until = tag(p!, 'End_Time');
        if (airport) out.push({ airport, kind: 'groundStop', ...(until ? { until } : {}) });
      }
    } else if (name.includes('ground delay')) {
      for (const [, g] of type!.matchAll(/<Ground_Delay>([\s\S]*?)<\/Ground_Delay>/g)) {
        const airport = tag(g!, 'ARPT');
        const avgMin = toMinutes(tag(g!, 'Avg'));
        const maxMin = toMinutes(tag(g!, 'Max'));
        if (airport)
          out.push({
            airport,
            kind: 'groundDelay',
            ...(avgMin !== undefined ? { avgMin } : {}),
            ...(maxMin !== undefined ? { maxMin } : {}),
          });
      }
    } else {
      for (const [, d] of type!.matchAll(/<Delay>([\s\S]*?)<\/Delay>/g)) {
        const airport = tag(d!, 'ARPT');
        for (const [, kind, body] of d!.matchAll(
          /<Arrival_Departure Type="(Arrival|Departure)">([\s\S]*?)<\/Arrival_Departure>/g,
        )) {
          const avgMin = toMinutes(tag(body!, 'Min'));
          const maxMin = toMinutes(tag(body!, 'Max'));
          if (airport)
            out.push({
              airport,
              kind: kind === 'Arrival' ? 'arrival' : 'departure',
              ...(avgMin !== undefined ? { avgMin } : {}),
              ...(maxMin !== undefined ? { maxMin } : {}),
            });
        }
      }
    }
  }
  return out;
}

export const usAirportDelays = () =>
  memo(
    'faa-nas-status',
    5,
    async () => {
      guardApi('faa_status');
      trackApi('faa_status');
      const res = await fetch(URL, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`faa_status ${res.status}`);
      return parseFaa(await res.text());
    },
    60,
  );
