import {
  AIRLINE_TIERS_CHECKED_AT,
  BAGGAGE_CHECKED_AT,
  EMERGENCY_CHECKED_AT,
  ESSENTIALS_CHECKED_AT,
  TRANSIT_CHECKED_AT,
} from '@trippocket/shared';
import { CITY_EVENTS_CHECKED_AT } from '../../data/cityEvents';
import { CUSTOMS_CHECKED_AT } from '../../data/customs.data';
import { CITY_LOCAL_CHECKED_AT } from '../../data/cityLocal';
import { KR_STATIONS_CHECKED_AT } from '../../data/krStations';
import { TRANSIT_CARDS_CHECKED_AT } from '../../data/transitCards';
import { TRANSIT_GUIDE_CHECKED_AT } from '../../data/transitGuide';
import { UPDATED as LEGAL_UPDATED } from '../legal/content.ko';

/**
 * 앱에 "YYYY-MM-DD 업데이트·확인"으로 보이거나 월간 갱신에서 확인하는 날짜 (사용자 요청 2026-12-12).
 * 월간 갱신 요청문이 이 목록을 그대로 보여 주고, 확인한 항목은 그날 날짜로 바꾸게 한다.
 * 새 *_CHECKED_AT 상수를 만들면 여기에 더한다 — checkedDates.test.ts가 빠진 것을 찾는다
 */
export interface CheckedDate {
  /** 상수 이름 */
  name: string;
  date: string;
  file: string;
  /** 무엇을 확인한 날짜인지 (요청문에 그대로) */
  what: string;
  /** 앱 화면에 날짜가 보이는 곳 (없으면 요청문에만) */
  shown?: string;
  /** 내용이 그대로여도 확인했으면 바꾸는가 (법적 고지는 글을 고친 날만) */
  onlyWhenChanged?: true;
}

export const CHECKED_DATES: readonly CheckedDate[] = [
  {
    name: 'ESSENTIALS_CHECKED_AT',
    date: ESSENTIALS_CHECKED_AT,
    file: 'packages/shared/src/data/essentials.ts',
    what: 'A1 입국 필수 항목',
    shown: '여행 준비 → 입국 준비 첫 줄·출처',
  },
  {
    name: 'TRAVEL_EVENTS[].checkedAt',
    date: '항목마다',
    file: 'packages/shared/src/data/essentials.ts',
    what: 'A2 나라별 이벤트',
    shown: '입국 준비 이벤트 카드',
  },
  {
    name: 'CITY_EVENTS_CHECKED_AT',
    date: CITY_EVENTS_CHECKED_AT,
    file: 'apps/web/src/data/cityEvents.ts (자료: cityEvents.data.ts)',
    what: 'A2-2 도시 축제·행사',
    shown: '마이 → 도시 축제·행사 첫 줄',
  },
  {
    name: 'EMERGENCY_CHECKED_AT',
    date: EMERGENCY_CHECKED_AT,
    file: 'packages/shared/src/data/emergency.ts',
    what: 'A4 긴급 연락처',
    shown: '빠른 메뉴 → 긴급 연락처 아래',
  },
  {
    name: 'CUSTOMS_CHECKED_AT',
    date: CUSTOMS_CHECKED_AT,
    file: 'apps/web/src/data/customs.data.ts',
    what: 'A6 나라·지역별 면세·검역',
    shown: '실험실 면세·검역 주의 카드 아래',
  },
  {
    name: 'BAGGAGE_CHECKED_AT',
    date: BAGGAGE_CHECKED_AT,
    file: 'packages/shared/src/data/baggage.ts',
    what: 'B3 수하물 대표값',
    shown: '항공 예약 → 수하물 안내',
  },
  {
    name: 'AIRLINE_TIERS_CHECKED_AT',
    date: AIRLINE_TIERS_CHECKED_AT,
    file: 'packages/shared/src/data/airlineTiers.ts',
    what: 'B4 항공사 회원 등급',
  },
  {
    name: 'TRANSIT_CHECKED_AT',
    date: TRANSIT_CHECKED_AT,
    file: 'packages/shared/src/data/transit.ts',
    what: 'B5 철도·지하철·버스 이름',
  },
  {
    name: 'KR_STATIONS_CHECKED_AT',
    date: KR_STATIONS_CHECKED_AT,
    file: 'apps/web/src/data/krStations.ts',
    what: 'B6 국내 역·터미널',
  },
  {
    name: 'TRANSIT_CARDS_CHECKED_AT',
    date: TRANSIT_CARDS_CHECKED_AT,
    file: 'apps/web/src/data/transitCards.ts',
    what: 'B7 교통카드·결제 팁',
  },
  {
    name: 'CITY_LOCAL_CHECKED_AT',
    date: CITY_LOCAL_CHECKED_AT,
    file: 'apps/web/src/data/cityLocal.ts',
    what: 'B8 도시별 현지 정보 (cityLocal2.ts 포함)',
  },
  {
    name: 'TRANSIT_GUIDE_CHECKED_AT',
    date: TRANSIT_GUIDE_CHECKED_AT,
    file: 'apps/web/src/data/transitGuide.ts',
    what: 'B9 대중교통 안내',
    shown: '빠른 메뉴 → 현지 정보 → 대중교통 안내',
  },
  {
    name: 'UPDATED',
    date: LEGAL_UPDATED,
    file: 'apps/web/src/features/legal/content.ko.ts',
    what: 'E1 개인정보처리방침·약관·출처',
    shown: '법적 고지 위 "업데이트"',
    onlyWhenChanged: true,
  },
];
