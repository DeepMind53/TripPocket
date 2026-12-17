/**
 * 밤하늘·나라별 배경 요소 (2026-12-15 사용자 요청): 해가 지면 달(실제 모양), 나라·계절·명절 풍경, 밤하늘 이벤트,
 * 날씨 변화 연출. 모두 기기 안 계산 (외부 요청 없음) — 순수 함수. 그리기는 features/common/skyExtras.ts
 */
import { citySky } from './citySky';
import type { Sky } from './weatherBackdrop';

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
export type Blossom =
  | 'sakura'
  | 'plum'
  | 'tulip'
  | 'jacaranda'
  | 'marigold'
  | 'canola'
  /** 수국 (일본 6~7월 · 제주 6~7월) */
  | 'hydrangea'
  /** 라벤더 (삿포로·후라노 7월) */
  | 'lavender'
  /** 은행잎 (한국 10월 말~11월 중순, 단풍과 섞임) */
  | 'ginkgo'
  /** 동백 (남해안·제주 12~3월, 눈 오는 날에도) */
  | 'camellia'
  /** 코스모스 (한국 9월 중순~10월 중순) */
  | 'cosmos'
  /** 철쭉 (한국 벚꽃 뒤 4월 말~5월 초) */
  | 'azalea';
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
  | 'paperLantern'
  /** 칠석(한국·중화권 음력 7/7) · 다나바타(일본 7/7) 밤: 소원 종이 대나무, 견우·직녀 별과 까치 다리 */
  | 'tanabata'
  /** 설날·정월대보름 낮 (한국): 연날리기 */
  | 'kites';

/** 도시 상징 실루엣 (한국·일본·대만·중국 큰 도시, 2026-12-16 사용자 요청) */
export type Landmark =
  | 'namsan'
  | 'gwangan'
  | 'cheomseongdae'
  | 'hallasan'
  | 'hanok'
  | 'skytree'
  | 'castle'
  | 'pagoda'
  | 'torii'
  | 'fuji'
  | 'ferris'
  | 'yatai'
  | 'taipei101'
  | 'pearl'
  | 'greatWall'
  | 'karst'
  | 'deer';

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
  /** 도시 상징 실루엣 (화면 아래 오른쪽) */
  landmark: Landmark | null;
  /** 계절 별자리 (맑은 밤 흐린 선): 겨울 오리온 · 여름 대삼각형 */
  constellation: 'orion' | 'summer' | null;
  /** 해 질 녘 맑은 서쪽 하늘의 밝은 별 (금성) */
  eveningStar: boolean;
  /** 크리스마스 이브·당일 밤: 썰매가 달 앞을 지난다 */
  santa: boolean;
  /** 뇌우 중 우박 */
  hail: boolean;
  /** 개기월식 밤: 붉은 달 */
  eclipse: boolean;
}

/** 음력 명절 (양력, 2026~2028 — 해마다 늘린다) */
const LUNAR: Record<'newYear' | 'lantern' | 'chuseok' | 'chilseok', readonly string[]> = {
  newYear: ['2026-02-17', '2027-02-06', '2028-01-26'],
  lantern: ['2026-03-03', '2027-02-20', '2028-02-09'],
  chuseok: ['2026-09-25', '2027-09-15', '2028-10-03'],
  chilseok: ['2026-08-19', '2027-08-08', '2028-08-26'],
};
/** 개기월식 (2028·2029) */
const ECLIPSE = ['2028-12-31', '2029-06-26'];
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
    if (lat < 37 && within(date, 320, 410)) return 'sakura';
    if (lat < 41 && within(date, 405, 430)) return 'sakura';
    if (lat >= 41 && within(date, 425, 515)) return 'sakura';
    if (lat >= 30 && lat < 41 && within(date, 601, 710)) return 'hydrangea';
    return null;
  }
  if (country === 'KR') {
    const sakura =
      lat < 34
        ? within(date, 320, 405)
        : lat < 36
          ? within(date, 325, 410)
          : within(date, 401, 418);
    if (sakura) return 'sakura';
    if (within(date, 419, 510)) return 'azalea';
    if (lat < 34 && within(date, 610, 715)) return 'hydrangea';
    if (within(date, 915, 1015)) return 'cosmos';
    if (within(date, 1025, 1115)) return 'ginkgo';
    if (lat < 35.5 && (within(date, 1201, 1231) || within(date, 101, 310))) return 'camellia';
    return null;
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
  // 칠석·다나바타 (밤), 오봉 (일본 8/13~16 밤, 강에 등불)
  if (night && country === 'JP' && within(date, 707, 707)) return 'tanabata';
  if (night && (country === 'KR' || CHINESE.has(country)) && near(date, LUNAR.chilseok, 0, 0))
    return 'tanabata';
  if (night && country === 'JP' && within(date, 813, 816)) return 'krathong';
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
  // 중추절: 중화권도 큰 달·옥토끼
  if (CHINESE.has(country) && night && near(date, LUNAR.chuseok, 1, 1)) return 'harvestMoon';
  // 설날·정월대보름 낮: 연날리기
  if (
    country === 'KR' &&
    !night &&
    (near(date, LUNAR.newYear, 1, 1) || near(date, LUNAR.lantern, 0, 0))
  )
    return 'kites';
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
  /** 지금 하늘 — 날씨와 어울리지 않는 것은 뺀다 (fitWeather) */
  sky?: Sky | undefined;
  /** 지금 WMO 날씨 코드 (96·99 = 우박) */
  code?: number | undefined;
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** 해 뜰 녘·해 질 녘 (해 시각 앞뒤 40분) */
/**
 * 해·달 높이 0~1 (1 = 가장 높이, 2026-12-17 사용자 요청 "시간에 따라 높아지고 낮아지게").
 * 낮: 해 뜰 때 0 → 한낮 1 → 질 때 0. 밤: 해 진 뒤 0 → 한밤 1 → 해 뜨기 전 0 (달을 밤 동안 같은 꼴로).
 * 해 시각을 모르면 0.8 (예전 자리와 비슷하게)
 */
export function skyHeight(now: string, sun: { rise: string; set: string } | null): number {
  if (!sun) return 0.8;
  const n = toMin(now);
  const rise = toMin(sun.rise);
  const set = toMin(sun.set);
  if (set <= rise) return 0.8;
  const p =
    n >= rise && n < set
      ? (n - rise) / (set - rise)
      : ((n - set + 1440) % 1440) / (1440 - (set - rise));
  return Math.max(0, Math.min(1, Math.sin(Math.PI * p)));
}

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
  const bugsOk = !i.night && i.clearSky && mild && Math.abs(i.lat) > 15;
  const glow = glowOf(i.now, i.sun);
  const raw: SkyExtras = {
    blossom: city.blossom ?? blossomOf(country, i.date, i.lat),
    maple: mapleOf(country, i.date, i.lat),
    festival: city.festival ?? festivalOf(country, i.date, i.night, i.moon),
    meteors: !i.night || !i.clearSky ? 'none' : meteorShower(i.date) ? 'many' : 'few',
    aurora: i.night && i.clearSky && auroraSeason && (AURORA.has(country) || Math.abs(i.lat) >= 62),
    rainbow: !i.night && i.clearSky && i.rainedRecently,
    heat: !i.night && i.temp !== undefined && i.temp >= 33,
    frost: i.temp !== undefined && i.temp <= -5,
    fireflies:
      i.night &&
      FIREFLY.has(country) &&
      month >= 6 &&
      month <= 8 &&
      (i.temp === undefined || i.temp >= 18),
    glow,
    balloons: country === 'TR' && !i.night && i.clearSky && i.now < '10:00',
    satellite: i.night && i.clearSky,
    seagulls: city.coast && !i.night,
    palms: city.tropical,
    harbor: city.harbor,
    milkyWay: city.milkyWay && i.clearSky,
    laser: city.laser,
    sparkle: city.sparkle,
    plane: !!i.tripEdge || city.planes,
    bugs: !bugsOk ? null : m >= 4 && m <= 6 ? 'butterfly' : m >= 9 && m <= 10 ? 'dragonfly' : null,
    landmark: city.landmark,
    constellation:
      !i.night || !i.clearSky
        ? null
        : m === 12 || m <= 2
          ? 'orion'
          : m >= 6 && m <= 8
            ? 'summer'
            : null,
    eveningStar: glow === 'dusk' && i.clearSky,
    santa:
      i.night &&
      within(i.date, 1224, 1225) &&
      (XMAS.has(country) || country === 'KR' || country === 'JP'),
    hail: i.code === 96 || i.code === 99,
    eclipse: i.night && near(i.date, ECLIPSE, 0, 0),
  };
  return fitWeather(raw, i.sky ?? (i.wet ? 'rain' : i.clearSky ? 'clear' : 'cloud'));
}

/** 비·눈에도 어울리는 명절 풍경 (등·전구·얼음·큰 달) */
const WET_FESTIVAL: ReadonlySet<Festival> = new Set([
  'paperLantern',
  'redLantern',
  'twinkle',
  'iceLights',
  'harvestMoon',
]);
/** 안개 속에서 어색한 것 (하늘이 안 보이는데 하늘에 있는 것) */
const FOG_DROP: ReadonlySet<Festival> = new Set(['fireworks', 'skyLantern', 'kites', 'tanabata']);

/**
 * 날씨와 겹쳐 그릴 때 어색한 것은 뺀다 (2026-12-16 사용자 요청 "날씨 + 달 + 나머지 조합, 이상하면 날씨와 달만").
 * 비·눈: 등·전구·도시 실루엣·항구 불빛·서리만 (눈 오는 날 동백·산타는 남김), 뇌우: 실루엣·우박·서리만,
 * 안개·흐림: 하늘의 별·불꽃·연은 뺌
 */
export function fitWeather(x: SkyExtras, sky: Sky): SkyExtras {
  const snow = sky === 'snow' || sky === 'sleet';
  const wet = snow || sky === 'drizzle' || sky === 'rain' || sky === 'storm';
  const hazy = sky === 'fog';
  const clearish = sky === 'clear' || sky === 'partly';
  if (sky === 'storm')
    return { ...NONE, landmark: x.landmark, hail: x.hail, frost: x.frost, harbor: x.harbor };
  if (wet)
    return {
      ...NONE,
      landmark: x.landmark,
      harbor: x.harbor,
      palms: x.palms,
      frost: x.frost,
      sparkle: x.sparkle,
      festival: x.festival && WET_FESTIVAL.has(x.festival) ? x.festival : null,
      blossom: snow && x.blossom === 'camellia' ? 'camellia' : null,
      santa: snow && x.santa,
    };
  return {
    ...x,
    hail: false,
    festival: x.festival && hazy && FOG_DROP.has(x.festival) ? null : x.festival,
    meteors: clearish ? x.meteors : 'none',
    aurora: clearish && x.aurora,
    milkyWay: clearish && x.milkyWay,
    constellation: clearish ? x.constellation : null,
    eveningStar: clearish && x.eveningStar,
    satellite: clearish && x.satellite,
    laser: !hazy && x.laser,
    balloons: !hazy && x.balloons,
    rainbow: clearish && x.rainbow,
    glow: hazy ? null : x.glow,
  };
}

/** 아무것도 없는 상태 */
export const NONE: SkyExtras = {
  blossom: null,
  maple: false,
  festival: null,
  meteors: 'none',
  aurora: false,
  rainbow: false,
  heat: false,
  frost: false,
  fireflies: false,
  glow: null,
  balloons: false,
  satellite: false,
  seagulls: false,
  palms: false,
  harbor: false,
  milkyWay: false,
  laser: false,
  sparkle: false,
  plane: false,
  bugs: null,
  landmark: null,
  constellation: null,
  eveningStar: false,
  santa: false,
  hail: false,
  eclipse: false,
};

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
