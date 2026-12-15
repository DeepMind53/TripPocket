/**
 * 밤하늘·나라별 배경 요소 (2026-12-15 사용자 요청): 해가 지면 달(실제 모양), 나라·계절·명절 풍경, 밤하늘 이벤트,
 * 날씨 변화 연출. 모두 기기 안 계산 (외부 요청 없음) — 순수 함수. 그리기는 features/common/skyExtras.ts
 */
import { citySky } from './citySky';

const SYNODIC = 29.530588853;
/** 2000-01-06 18:14 UTC 신월 */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

export type MoonPhase = 'new' | 'crescent' | 'quarter' | 'gibbous' | 'full';

export interface Moon {
  /** 월령 (0 = 신월, ~14.8 = 보름) */
  age: number;
  /** 밝은 부분 비율 0~1 */
  lit: number;
  /** 차오르는 중 (상현 쪽) */
  waxing: boolean;
  phase: MoonPhase;
}

/** 그 순간의 달 모양 (평균 삭망월로 어림, 하루 안쪽 오차) */
export function moonAt(ms: number): Moon {
  const age = ((((ms - NEW_MOON_MS) / 86_400_000) % SYNODIC) + SYNODIC) % SYNODIC;
  const lit = (1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2;
  const waxing = age < SYNODIC / 2;
  const phase: MoonPhase =
    lit < 0.03
      ? 'new'
      : lit < 0.35
        ? 'crescent'
        : lit < 0.65
          ? 'quarter'
          : lit < 0.96
            ? 'gibbous'
            : 'full';
  return { age, lit, waxing, phase };
}

/** 지금이 밤인가 (현지 HH:mm). 해 시각을 모르면(극지) 겨울철 고위도만 밤 */
export function isNightAt(
  now: string,
  sun: { rise: string; set: string } | null,
  month: number,
  lat: number,
): boolean {
  if (!sun) {
    const winter = lat >= 0 ? month >= 10 || month <= 3 : month >= 4 && month <= 9;
    return winter;
  }
  return now < sun.rise || now >= sun.set;
}

/** 떨어지는 꽃: 벚꽃·매화·튤립(네덜란드)·자카란다(호주·리스본, 보라)·금잔화(멕시코 망자의 날) */
export type Blossom = 'sakura' | 'plum' | 'tulip' | 'jacaranda' | 'marigold' | 'canola';
export type Festival =
  /** 한국 추석·정월대보름: 크고 밝은 보름달, 토끼가 늘 방아를 찧는다 */
  | 'harvestMoon'
  /** 대만·중국 원소절 등: 천등이 떠오른다 */
  | 'skyLantern'
  /** 태국 러이끄라통 (11월 보름): 물 위 등불 */
  | 'krathong'
  /** 설 (중화권·베트남): 붉은 등이 걸린다 */
  | 'redLantern'
  /** 12월: 반짝이는 줄 전구 */
  | 'twinkle'
  /** 태국 송끄란 (4/13~15, 낮): 물총 물줄기 */
  | 'songkran'
  /** 불꽃놀이: 새해 전야(모든 나라) · 일본 여름 불꽃축제 · 미국 7/4 · 프랑스 7/14 */
  | 'fireworks'
  /** 핼러윈 (영미권 10/25~31 밤): 박쥐가 달 앞을 지난다 */
  | 'bats'
  /** 인도 디왈리 밤: 바닥에 등잔불 */
  | 'diya'
  /** 인도 홀리 (낮): 색가루가 퍼진다 */
  | 'holi'
  /** 삿포로 눈 축제 · 하얼빈 빙등제: 바닥에 빛나는 얼음 조각 */
  | 'iceLights'
  /** 연등(석가탄신일 앞) · 서울 빛초롱 · 호이안 거리: 색색 종이 등 줄 */
  | 'paperLantern';

export interface SkyExtras {
  blossom: Blossom | null;
  maple: boolean;
  festival: Festival | null;
  /** 별똥별: 맑은 밤 가끔 · 유성우(8월 중순·12월 중순)에 자주 */
  meteors: 'none' | 'few' | 'many';
  aurora: boolean;
  /** 비 그친 낮 무지개 */
  rainbow: boolean;
  /** 33°C 이상 아지랑이 */
  heat: boolean;
  /** -5°C 이하 서리 */
  frost: boolean;
  /** 여름밤 반딧불이 */
  fireflies: boolean;
  /** 해 뜰 녘·해 질 녘 (앞뒤 40분) 노을빛 */
  glow: 'dawn' | 'dusk' | null;
  /** 튀르키예 맑은 아침 열기구 */
  balloons: boolean;
  /** 맑은 밤 가끔 지나가는 인공위성 */
  satellite: boolean;
  /** 바닷가 낮 갈매기 */
  seagulls: boolean;
  /** 열대 바닷가 야자수 */
  palms: boolean;
  /** 밤 항구 불빛이 물에 비친다 */
  harbor: boolean;
  /** 은하수 */
  milkyWay: boolean;
  /** 레이저 쇼 */
  laser: boolean;
  /** 에펠탑 반짝임 */
  sparkle: boolean;
  /** 여행 첫날·마지막 날: 비행기가 지나간다 */
  plane: boolean;
  /** 봄·초여름 맑은 낮 나비 · 초가을 잠자리 */
  bugs: 'butterfly' | 'dragonfly' | null;
}

/** 음력 명절 (양력, 2026~2028 — 해마다 늘린다) */
const LUNAR: Record<'newYear' | 'lantern' | 'chuseok', readonly string[]> = {
  newYear: ['2026-02-17', '2027-02-06', '2028-01-26'],
  lantern: ['2026-03-03', '2027-02-20', '2028-02-09'],
  chuseok: ['2026-09-25', '2027-09-15', '2028-10-03'],
};
/** 인도 명절 (양력, 2026~2028) */
const INDIA: Record<'diwali' | 'holi', readonly string[]> = {
  diwali: ['2026-11-08', '2027-10-29', '2028-10-17'],
  holi: ['2026-03-04', '2027-03-22', '2028-03-11'],
};
/** 핼러윈을 크게 지내는 나라 */
const HALLOWEEN = new Set(['US', 'CA', 'IE', 'GB']);
/** 반딧불이가 사는 따뜻한 곳 */
const FIREFLY = new Set(['KR', 'JP', 'TW', 'CN', 'TH', 'VN', 'MY', 'PH', 'LA', 'KH', 'US']);
const near = (date: string, list: readonly string[], before: number, after: number) =>
  list.some((d) => {
    const diff = (Date.parse(date) - Date.parse(d)) / 86_400_000;
    return diff >= -before && diff <= after;
  });

const CHINESE = new Set(['TW', 'CN', 'HK', 'MO', 'SG', 'MY', 'VN']);
/** 12월 줄 전구를 거는 나라 (기독교 문화권·크리스마스가 큰 곳) */
const XMAS = new Set([
  'US',
  'CA',
  'GB',
  'IE',
  'FR',
  'DE',
  'AT',
  'CH',
  'IT',
  'ES',
  'PT',
  'NL',
  'BE',
  'LU',
  'DK',
  'NO',
  'SE',
  'FI',
  'IS',
  'PL',
  'CZ',
  'HU',
  'HR',
  'SI',
  'SK',
  'GR',
  'AU',
  'NZ',
  'PH',
  'MX',
  'BR',
  'AR',
]);
/** 오로라가 보이는 나라 (고위도) */
const AURORA = new Set(['IS', 'NO', 'FI', 'SE', 'GL']);

/** 월-일을 숫자로 (3월 20일 = 320) */
const md = (date: string) => Number(date.slice(5, 7)) * 100 + Number(date.slice(8, 10));
const within = (date: string, from: number, to: number) => md(date) >= from && md(date) <= to;

/** 벚꽃·매화 철: 일본·한국은 위도로 남쪽부터 (일본 오키나와 1~2월 · 규슈~간토 3월 말 · 도호쿠 4월 · 홋카이도 5월 초) */
export function blossomOf(country: string, date: string, lat: number): Blossom | null {
  if (country === 'JP') {
    if (lat < 27) return within(date, 120, 220) ? 'sakura' : null;
    if (lat < 37) return within(date, 320, 410) ? 'sakura' : null;
    if (lat < 41) return within(date, 405, 430) ? 'sakura' : null;
    return within(date, 425, 515) ? 'sakura' : null;
  }
  if (country === 'KR') {
    if (lat < 34) return within(date, 320, 405) ? 'sakura' : null;
    if (lat < 36) return within(date, 325, 410) ? 'sakura' : null;
    return within(date, 401, 418) ? 'sakura' : null;
  }
  if (country === 'TW') return within(date, 115, 228) ? 'plum' : null;
  if (country === 'CN') return within(date, 201, 331) ? 'plum' : null;
  if (country === 'US') return within(date, 320, 410) ? 'sakura' : null;
  if (country === 'NL') return within(date, 401, 510) ? 'tulip' : null;
  if (country === 'AU') return within(date, 1015, 1130) ? 'jacaranda' : null;
  if (country === 'PT') return within(date, 501, 615) ? 'jacaranda' : null;
  if (country === 'MX') return within(date, 1025, 1103) ? 'marigold' : null;
  return null;
}

/** 단풍 철: 한국·일본·중국·대만·캐나다 (남반구는 4~5월) */
export function mapleOf(country: string, date: string, lat: number): boolean {
  if (lat < 0) return within(date, 401, 520);
  if (country === 'KR') return within(date, 1010, 1115);
  if (country === 'JP') return within(date, 1020, 1205);
  if (country === 'CN' || country === 'TW' || country === 'CA' || country === 'US')
    return within(date, 1001, 1120);
  return false;
}

export function festivalOf(
  country: string,
  date: string,
  night: boolean,
  moon: Moon,
): Festival | null {
  // 새해 전야 밤 (12/31 저녁 ~ 1/1 새벽) — 모든 나라
  if (night && (within(date, 1231, 1231) || within(date, 101, 101))) return 'fireworks';
  if (night && country === 'JP' && within(date, 720, 820)) return 'fireworks';
  if (night && country === 'US' && within(date, 704, 704)) return 'fireworks';
  if (night && country === 'FR' && within(date, 714, 714)) return 'fireworks';
  if (night && HALLOWEEN.has(country) && within(date, 1025, 1031)) return 'bats';
  if (country === 'IN' && night && near(date, INDIA.diwali, 1, 1)) return 'diya';
  if (country === 'IN' && !night && near(date, INDIA.holi, 0, 1)) return 'holi';
  if (
    country === 'KR' &&
    night &&
    (near(date, LUNAR.chuseok, 1, 1) || near(date, LUNAR.lantern, 0, 0))
  )
    return 'harvestMoon';
  if (CHINESE.has(country) && night && near(date, LUNAR.lantern, 1, 1)) return 'skyLantern';
  if (CHINESE.has(country) && near(date, LUNAR.newYear, 3, 7)) return 'redLantern';
  if (country === 'TH' && night && Number(date.slice(5, 7)) === 11 && moon.phase === 'full')
    return 'krathong';
  if (country === 'TH' && !night && within(date, 413, 415)) return 'songkran';
  if (XMAS.has(country) && within(date, 1201, 1231)) return 'twinkle';
  if ((country === 'KR' || country === 'JP') && within(date, 1215, 1225)) return 'twinkle';
  return null;
}

/** 유성우 극대 무렵 (페르세우스 8/11~13 · 쌍둥이자리 12/12~15) */
export const meteorShower = (date: string) => within(date, 811, 813) || within(date, 1212, 1215);

export interface SkyInput {
  country: string | undefined;
  date: string;
  lat: number;
  night: boolean;
  moon: Moon;
  /** 지금 하늘 (맑음·구름 조금이면 별이 보인다) */
  clearSky: boolean;
  /** 비·눈이 오는 중 */
  wet: boolean;
  /** 지금 기온 (모르면 undefined) */
  temp: number | undefined;
  /** 오늘 지난 3시간 안에 비가 왔다 */
  rainedRecently: boolean;
  /** 현지 지금 HH:mm */
  now: string;
  /** 현지 일출·일몰 (모르면 null) */
  sun: { rise: string; set: string } | null;
  /** 여행 도시 id (data/cities.ts) */
  city?: string | undefined;
  /** 오늘이 여행 첫날·마지막 날 */
  tripEdge?: boolean;
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** 해 뜰 녘·해 질 녘 (해 시각 앞뒤 40분) */
export function glowOf(now: string, sun: { rise: string; set: string } | null) {
  if (!sun) return null;
  const n = toMin(now);
  if (Math.abs(n - toMin(sun.rise)) <= 40) return 'dawn';
  if (Math.abs(n - toMin(sun.set)) <= 40) return 'dusk';
  return null;
}

export function skyExtras(i: SkyInput): SkyExtras {
  const country = i.country ?? '';
  const month = Number(i.date.slice(5, 7));
  const auroraSeason = i.lat >= 0 ? month >= 9 || month <= 3 : month >= 4 && month <= 9;
  const city = citySky(i.city, country, i.date, i.now, i.night, i.moon);
  // 계절 (남반구는 반년 밀림): 봄·초여름 나비, 초가을 잠자리
  const m = i.lat < 0 ? ((month + 5) % 12) + 1 : month;
  const mild = i.temp === undefined || (i.temp >= 14 && i.temp <= 30);
  const bugsOk = !i.night && i.clearSky && !i.wet && mild && Math.abs(i.lat) > 15;
  return {
    blossom: i.wet ? null : (city.blossom ?? blossomOf(country, i.date, i.lat)),
    maple: !i.wet && mapleOf(country, i.date, i.lat),
    festival: i.wet ? null : (city.festival ?? festivalOf(country, i.date, i.night, i.moon)),
    meteors: !i.night || !i.clearSky ? 'none' : meteorShower(i.date) ? 'many' : 'few',
    aurora: i.night && i.clearSky && auroraSeason && (AURORA.has(country) || Math.abs(i.lat) >= 62),
    rainbow: !i.night && i.clearSky && i.rainedRecently,
    heat: !i.night && i.temp !== undefined && i.temp >= 33,
    frost: i.temp !== undefined && i.temp <= -5,
    fireflies:
      i.night &&
      !i.wet &&
      FIREFLY.has(country) &&
      month >= 6 &&
      month <= 8 &&
      (i.temp === undefined || i.temp >= 18),
    glow: i.wet ? null : glowOf(i.now, i.sun),
    balloons: country === 'TR' && !i.night && i.clearSky && i.now < '10:00',
    satellite: i.night && i.clearSky,
    seagulls: city.coast && !i.night && !i.wet,
    palms: city.tropical,
    harbor: city.harbor,
    milkyWay: city.milkyWay && i.clearSky,
    laser: city.laser && !i.wet,
    sparkle: city.sparkle,
    plane: !!i.tripEdge && !i.wet,
    bugs: !bugsOk ? null : m >= 4 && m <= 6 ? 'butterfly' : m >= 9 && m <= 10 ? 'dragonfly' : null,
  };
}

/** 오늘 지난 3시간 안에 비·눈 코드가 있었는가 (시간별 날씨 코드, 지금 시) */
export function rainedWithin(
  codes: readonly number[] | undefined,
  hour: number,
  span = 3,
): boolean {
  if (!codes) return false;
  for (let h = Math.max(0, hour - span); h < hour; h++) {
    const c = codes[h];
    if (c !== undefined && c >= 51 && c <= 82) return true;
  }
  return false;
}
