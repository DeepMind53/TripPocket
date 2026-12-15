import type { Blossom, Festival, Landmark, Moon } from './skyScene';

/**
 * 도시별 배경 특징 (2026-12-15 사용자 요청 "많이 가는 해외 30곳·국내 10곳 중점, 그 밖의 도시도").
 * 근거: 아고다·대한항공 2025 한국인 해외 인기 도시(도쿄·오사카·후쿠오카·나트랑·발리·다낭·방콕·삿포로·타이베이·푸꾸옥 …),
 * 국내 검색·국민여행조사(제주·서울·부산·속초·강릉·경주 …). 도시 id는 data/cities.ts
 */

/** 바닷가 도시 (낮에 갈매기) */
export const COAST = new Set([
  // 국내
  'busan',
  'jeju',
  'seogwipo',
  'gangneung',
  'sokcho',
  'yangyang',
  'yeosu',
  'tongyeong',
  'geoje',
  'namhae',
  'mokpo',
  'incheon',
  'donghae',
  'samcheok',
  'pohang',
  'ulsan',
  'boryeong',
  'taean',
  'gunsan',
  'ulleung',
  'wando',
  'ganghwa',
  // 해외
  'fukuoka',
  'naha',
  'yokohama',
  'kobe',
  'hakodate',
  'nagasaki',
  'otaru',
  'kamakura',
  'kagoshima',
  'qingdao',
  'dalian',
  'xiamen',
  'sanya',
  'weihai',
  'yantai',
  'keelung',
  'tamsui',
  'kenting',
  'penghu',
  'kaohsiung',
  'hongkong',
  'macau',
  'danang',
  'hoian',
  'nhatrang',
  'phuquoc',
  'halong',
  'phuket',
  'krabi',
  'kohsamui',
  'pattaya',
  'huahin',
  'cebu',
  'boracay',
  'bohol',
  'elnido',
  'singapore',
  'kotakinabalu',
  'penang',
  'langkawi',
  'bali',
  'lombok',
  'male',
  'guam',
  'saipan',
  'honolulu',
  'sydney',
  'goldcoast',
  'cairns',
  'perth',
  'auckland',
  'nadi',
  'sanfrancisco',
  'losangeles',
  'vancouver',
  'cancun',
  'nice',
  'barcelona',
  'lisbon',
  'porto',
  'santorini',
  'dubrovnik',
  'split',
  'venice',
  'istanbul',
  'dubai',
  'copenhagen',
  'reykjavik',
]);

/** 열대 바닷가 (화면 아래 구석에 야자수) */
export const TROPICAL = new Set([
  'naha',
  'sanya',
  'kenting',
  'danang',
  'hoian',
  'nhatrang',
  'phuquoc',
  'phuket',
  'krabi',
  'kohsamui',
  'pattaya',
  'huahin',
  'cebu',
  'boracay',
  'bohol',
  'elnido',
  'kotakinabalu',
  'langkawi',
  'bali',
  'lombok',
  'male',
  'guam',
  'saipan',
  'honolulu',
  'cairns',
  'goldcoast',
  'nadi',
  'cancun',
]);

/** 빛이 적어 맑은 밤 은하수가 보이는 곳 */
const DARK = new Set([
  'ulaanbaatar',
  'queenstown',
  'male',
  'ulleung',
  'alishan',
  'lijiang',
  'sapa',
]);

/** 밤마다 바다에 도시 불빛이 비치는 항구 (여수 밤바다 · 광안대교 · 빅토리아 항 …) */
const HARBOR = new Set([
  'yeosu',
  'busan',
  'tongyeong',
  'incheon',
  'hongkong',
  'macau',
  'kobe',
  'yokohama',
  'sydney',
  'singapore',
  'shanghai',
]);

/** 도시 상징 실루엣 (한국·일본·대만·중국 큰 도시, 2026-12-16 사용자 요청) */
const LANDMARKS: Record<string, Landmark> = {
  seoul: 'namsan',
  busan: 'gwangan',
  gyeongju: 'cheomseongdae',
  jeju: 'hallasan',
  seogwipo: 'hallasan',
  jeonju: 'hanok',
  andong: 'hanok',
  suwon: 'hanok',
  tokyo: 'skytree',
  osaka: 'castle',
  kyoto: 'pagoda',
  nara: 'deer',
  hiroshima: 'torii',
  hakone: 'fuji',
  shizuoka: 'fuji',
  yokohama: 'ferris',
  fukuoka: 'yatai',
  taipei: 'taipei101',
  shanghai: 'pearl',
  beijing: 'greatWall',
  guilin: 'karst',
  zhangjiajie: 'karst',
};

/** 석가탄신일 (연등이 일주일 전부터 거리에, 2026~2028) */
const BUDDHA = ['2026-05-24', '2027-05-13', '2028-05-02'];

const md = (date: string) => Number(date.slice(5, 7)) * 100 + Number(date.slice(8, 10));
const within = (date: string, from: number, to: number) => md(date) >= from && md(date) <= to;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const daysTo = (date: string, list: readonly string[]) =>
  Math.min(
    ...list.map((d) => (Date.parse(d) - Date.parse(date)) / 86_400_000).filter((x) => x >= 0),
  );

export interface CitySky {
  coast: boolean;
  tropical: boolean;
  /** 밤 항구 불빛 */
  harbor: boolean;
  /** 맑은 밤 은하수 */
  milkyWay: boolean;
  /** 밤 레이저 쇼 (홍콩 심포니 오브 라이트 · 싱가포르 스펙트라 · 라스베이거스) */
  laser: boolean;
  /** 에펠탑 반짝임 (밤 매시 정각 5분) */
  sparkle: boolean;
  /** 이 도시만의 꽃 (나라 기본값보다 먼저) */
  blossom: Blossom | null;
  /** 이 도시만의 명절·축제 (나라 기본값보다 먼저) */
  festival: Festival | null;
  landmark: Landmark | null;
  /** 공항 도시: 비행기가 자주 (인천) */
  planes: boolean;
}

export function citySky(
  id: string | undefined,
  country: string,
  date: string,
  now: string,
  night: boolean,
  moon: Moon,
): CitySky {
  const city = id ?? '';
  const sat = weekday(date) === 6;
  const hm = Number(now.slice(0, 2)) * 60 + Number(now.slice(3, 5));
  const laser =
    night &&
    ((city === 'hongkong' && hm >= 20 * 60 && hm < 20 * 60 + 10) ||
      (city === 'singapore' &&
        ((hm >= 20 * 60 && hm < 20 * 60 + 15) || (hm >= 21 * 60 && hm < 21 * 60 + 15))) ||
      city === 'lasvegas');
  return {
    coast: COAST.has(city),
    tropical: TROPICAL.has(city),
    harbor: night && HARBOR.has(city),
    milkyWay: night && DARK.has(city),
    laser,
    sparkle: city === 'paris' && night && hm % 60 < 5 && hm < 23 * 60 + 50,
    blossom: blossomIn(city, date),
    festival: festivalIn(city, country, date, night, sat, moon),
    landmark: LANDMARKS[city] ?? null,
    planes: city === 'incheon',
  };
}

function blossomIn(city: string, date: string): Blossom | null {
  // 제주 유채꽃 (3월 중순 ~ 4월 중순)
  if ((city === 'jeju' || city === 'seogwipo') && within(date, 315, 420)) return 'canola';
  // 홋카이도 라벤더 (7월)
  if ((city === 'sapporo' || city === 'otaru') && within(date, 701, 731)) return 'lavender';
  return null;
}

function festivalIn(
  city: string,
  country: string,
  date: string,
  night: boolean,
  sat: boolean,
  moon: Moon,
): Festival | null {
  if (!night) return null;
  // 치앙마이 이펭 (11월 보름 무렵 천등)
  if (city === 'chiangmai' && Number(date.slice(5, 7)) === 11 && moon.lit > 0.9)
    return 'skyLantern';
  // 스펀 (지금도 날마다 천등을 날린다)
  if (city === 'pingxi') return 'skyLantern';
  // 지우펀: 밤마다 골목에 붉은 등
  if (city === 'jiufen') return 'redLantern';
  // 호이안: 보름엔 강에 등불, 다른 밤엔 거리에 색 등
  if (city === 'hoian') return moon.phase === 'full' ? 'krathong' : 'paperLantern';
  // 다낭 국제 불꽃 축제 (6~7월 토요일 밤)
  if (city === 'danang' && sat && within(date, 601, 715)) return 'fireworks';
  // 부산 불꽃 축제 (11월 초 토요일 밤)
  if (city === 'busan' && sat && within(date, 1101, 1115)) return 'fireworks';
  // 삿포로 눈 축제 (2월 초) · 하얼빈 빙등제 (1월 ~ 2월 말)
  if (city === 'sapporo' && within(date, 204, 211)) return 'iceLights';
  if (city === 'harbin' && within(date, 105, 225)) return 'iceLights';
  // 서울 빛초롱 축제 (11월 초 ~ 중순)
  if (city === 'seoul' && within(date, 1101, 1117)) return 'paperLantern';
  // 석가탄신일 앞 일주일: 한국 어디나 연등
  if (country === 'KR' && daysTo(date, BUDDHA) <= 7) return 'paperLantern';
  return null;
}
