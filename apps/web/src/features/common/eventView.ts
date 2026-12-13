import type { Destination } from '@trippocket/shared';
import type { DomesticFestival } from '../../data/api/festivals';

/** 목록 한 줄: 앱 안 자료(해외)나 관광공사 자료(국내) */
export interface EventView {
  id: string;
  title: string;
  desc: string;
  from: string;
  until: string;
  /** 공식 안내 (국내 관광공사 자료는 없음) */
  url?: string | undefined;
  cities?: readonly string[];
}

/** 관광공사 축제 → 목록 한 줄 (설명 자리에 주소) */
export const festivalView = (f: DomesticFestival): EventView => ({
  id: `kto-${f.id}`,
  title: f.title,
  desc: f.address,
  from: f.start,
  until: f.end,
});

/** 국내 여행인가 (여행지가 모두 한국) — 국내는 관광공사 자료, 해외는 앱 안 자료 */
export const isDomestic = (destinations: readonly Pick<Destination, 'countryCode'>[]) =>
  destinations.length > 0 && destinations.every((d) => d.countryCode === 'KR');
