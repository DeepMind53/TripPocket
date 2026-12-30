/**
 * 앱 설정 (docs/12 §3, §5). 지금 있는 기능의 항목만 — 장소·환율·AI·동기화 항목은 해당 단계에서 추가.
 * 저장값이 잘못됐으면 그 항목만 기본값으로 되돌린다 (parseSettings).
 */
export interface Settings {
  theme: 'light' | 'dark' | 'system';
  /**
   * 화면 글자 배율(html font-size). 작게·보통·크게 3단계 (사용자 요청 2026-11-10):
   * 예전 가장 작은 90%를 새 "보통"으로, 그 90%·110%를 작게·크게 → 0.81 · 0.9 · 0.99
   */
  fontScale: 0.81 | 0.9 | 0.99;
  timeFormat: '24h' | '12h';
  haptics: boolean;
  /** 국내 길찾기 앱 — 해외는 늘 Google 지도 (2026-10-27). 예전 값 'google'은 기본값으로 */
  directionsApp: 'naver' | 'kakao' | 'ask';
  travelMode: 'transit' | 'walk' | 'car';
  /** 앱 안 국내 지도 (해외는 늘 Google, 2026-10-28). 예전 inAppMap 값은 parseSettings가 버림 */
  domesticMap: 'naver' | 'kakao' | 'ask';
  timeStepMin: 5 | 10 | 15 | 30;
  dimPastItems: boolean;
  /** 0 = 끄기 */
  backupReminderDays: number;
  /** 환율 계산에 환전 수수료 반영 (현찰 살 때 추정) */
  fxFeeEnabled: boolean;
  /** 0 ~ 10%, 0.05 단위 */
  fxFeePercent: number;
  language: 'ko' | 'en';
  // ── 2026-10-24 사용자 선택으로 추가 ──
  /** 앱을 열면: 홈 / 진행 중인 여행의 일정 / 마지막으로 본 화면 */
  startScreen: 'home' | 'ongoing' | 'last';
  /** 날짜 표시: 10.27 (화) / 10월 27일 (화) */
  dateFormat: 'dot' | 'korean';
  /** 일정 화면을 열 때 지도를 펼쳐 둘지 */
  planMapOpen: boolean;
  /** 일정 사이에 일출·일몰 시각 줄 (2026-10-27 실험실에서 정식) */
  sunTimes: boolean;
  /** 일정 사이 다음 장소까지 거리·걷는 시간 (2026-10-27 실험실에서 정식) */
  legDistance: boolean;
  /** 일정 줄 간격 좁게 (2026-10-27 실험실에서 정식, 기본 끔) */
  compactList: boolean;
  /** 그날 장소 1km 안의 가고 싶은 곳 알림 (2026-10-27 실험실에서 정식) */
  nearbyWish: boolean;
  /** 숙소 체크아웃 날 일정 맨 위에 체크아웃 시각 (2026-10-27 실험실에서 정식) */
  checkoutNotice: boolean;
  /** 오늘·지난 날 끝에 방문한 곳 수·이동 거리 (2026-10-27 실험실에서 정식) */
  dayRecap: boolean;
  /** 여행 중 일정 화면을 열면 진행 중인 일정으로 이동 (2026-10-27 실험실에서 정식) */
  nowScroll: boolean;
  /** 일정 시간 아래 날씨 주의 이모지 (2026-10-28 실험실에서 정식) */
  weatherMark: boolean;
  /** 출발 전 홈에 여행지 시차 (2026-10-28 실험실에서 정식) */
  jetLag: boolean;
  /** 일정 날짜 아래 현지 공휴일 (2026-10-28 실험실에서 정식) */
  localHoliday: boolean;
  /** 마지막 일정이 22시 이후면 늦은 귀가 안내 (2026-10-28 실험실에서 정식) */
  lateNight: boolean;
  /** 날짜별 대안 플랜(Plan B)·아침 컨디션 체크 (2026-11-03 실험실에서 정식) */
  planB: boolean;
  /** 사원·온천·해변·산 일정이 있는 날 챙길 것 (2026-11-03 실험실에서 정식) */
  placeTips: boolean;
  /** 예약 탭 위 숙소 없는 밤 안내 (2026-11-03 실험실에서 정식) */
  missingStay: boolean;
  /** 미세먼지·자외선이 나쁜 날 안내 (2026-11-03 실험실에서 정식) */
  airQuality: boolean;
  /** 홈 여행 카드 아래 여행지 소개(위키백과) (2026-11-03 실험실에서 정식) */
  cityIntro: boolean;
  /** 빠른 메뉴 대중교통 안내(요금·환승·앱) (2026-11-03 실험실에서 정식) */
  transitGuide: boolean;
  /** 빠른 메뉴 근처 찾기(편의점·약국·ATM·화장실) (2026-11-03 실험실에서 정식) */
  nearbyFind: boolean;
  /** 빠른 메뉴 공항 → 숙소 길찾기 (2026-11-03 실험실에서 정식) */
  arrivalRoute: boolean;
  /** 출발 7일 전부터 홈에 바우처·지도 준비 안내 (2026-11-10 실험실에서 정식) */
  offlineReady: boolean;
  /** 날씨 정보 화면에 여행 나라 외교부 안전공지 (2026-11-10 실험실에서 정식) */
  safetyNotice: boolean;
  /** 국내 여행이면 빠른 메뉴에 그 기간 축제·행사 (2026-11-10 실험실에서 정식) */
  festivals: boolean;
  /** 출발 당일 항공 예약 카드에 지연 정보 (2026-11-10 실험실에서 정식) */
  flightDelay: boolean;
  /** 여행 모드 — 여행 중 오늘·내일만 크게 (2026-11-10 실험실에서 정식, 이동 수단 travelMode와 다른 키) */
  tripMode: boolean;
  /** 노선도 — 일차 머리 미니맵, 누르면 여행 전체 노선도 (2026-11-10 실험실 두 개를 합쳐 정식) */
  routeMap: boolean;
  /** 2026-11-13 실험실에서 정식 (사용자 요청): 여행 중 현지 해가 지면 어둡게(테마가 시스템일 때) · 하루 한 줄 기록 · 다음 일정 카드를 그날 노선 색으로 */
  sunsetDark: boolean;
  dayNote: boolean;
  nextStopDayColor: boolean;
  /** 2026-11-13 2차 실험실에서 정식 (사용자 요청): 오늘의 한마디 · 걷기 좋은 시간 · 해 지기까지 (여행 중 홈·여행 모드), 더 짧은 순서 (일정) */
  phraseOfDay: boolean;
  bestWalkTime: boolean;
  daylightLeft: boolean;
  shorterOrder: boolean;
  // 2026-12-05 실험실에서 정식 (사용자 요청 "2,3,6,7 빼고 모두 적용") — 이름은 실험실 id 그대로
  bulkAdd: boolean;
  mapLink: boolean;
  splitBill: boolean;
  leavePush: boolean;
  todayShare: boolean;
  meetup: boolean;
  tripMark: boolean;
  restaurantReserve: boolean;
  bookingDrift: boolean;
  dayDistance: boolean;
  luggageHold: boolean;
  stationToStay: boolean;
  rainHours: boolean;
  offlinePrep: boolean;
  passportWarn: boolean;
  syncLine: boolean;
  tripRecap: boolean;
  savedToPlan: boolean;
  packCheck: boolean;
  taxiPick: boolean;
  cloneTrip: boolean;
  undatedTrip: boolean;
  // 2026-12-12 실험실에서 정식 (사용자 요청 "3,4,8,9,10,11,13") — 이름은 실험실 id 그대로
  pasteBooking: boolean;
  groupChanges: boolean;
  legSuggest: boolean;
  noPlaceFix: boolean;
  helpSearch: boolean;
  firstTripGuide: boolean;
  osmHours: boolean;
  // 2026-12-14 실험실에서 정식 (사용자 요청 "7~16번", 11~15번은 설정) — 이름은 실험실 id 그대로
  airportNow: boolean;
  embassyContacts: boolean;
  crowdForecast: boolean;
  airportBus: boolean;
  cityEvents: boolean;
  // 2026-12-14 실험실 5번 정식 (사용자 요청)
  dayLegMode: boolean;
  // 2026-12-15 실험실 9번 정식 (사용자 요청): 출발 전 시차 적응 계획
  jetLagPlan: boolean;
  // 2026-12-22 실험실 마지막 2개 정식 (사용자 요청 "남은 2개 적용, 설정으로 켜고 끄기"): 준비물 담당·컨셉 맞춤 준비물
  packAssignee: boolean;
  conceptPacking: boolean;
  // 2026-12-24 실험실 3·12번 정식 (사용자 요청 "나머지는 설정에 on off"): 면세·검역 주의, 별 보기 좋은 밤
  customsCheck: boolean;
  starNight: boolean;
  // 2026-12-28 실험실 4·5번 정식 (사용자 요청 "설정에 반영"): 오늘 옷차림, 지난 예약 도장
  outfitTip: boolean;
  pastStamp: boolean;
  /** ⚡ 빠른 메뉴 버튼 보이기 */
  quickButton: boolean;
  /** ⚡ 버튼을 2초 꾹 누르면 사진 찍기 (2026-12-23 사용자 요청) */
  quickHoldPhoto: boolean;
  /** AI 추천을 열 때 처음 골라 둘 카테고리 */
  aiCats: ('food' | 'cafe' | 'play')[];
  /** AI 추천 기준 위치 처음 값: 가까운 역(현재 위치) / 숙소 / 직접 입력 */
  aiAnchor: 'coords' | 'lodging' | 'text';
  /** 기능 안내 팝업으로 이미 물어본 일정 기능 (계정별, 기능마다 한 번만) */
  planPromptSeen: PlanFeature[];
  /** 없으면 옛 설정 → 일정 기능을 모두 끄고 다시 묻는다 (사용자 결정 2026-11-02) */
  planPromptV: 1;
}

/** 설정 "일정"의 켜고 끄는 항목. 처음에는 모두 끔, 접속할 때 하나씩 묻는다 (2026-11-02) */
// 2026-12-12 늘 켜짐 (사용자 요청, 설정에서 뺌): 여러 일정 붙여 넣기·지도 링크·예약 글 붙여 넣기·저장 장소 넣기·여행 복제·
// 날짜 미정 여행·도움말 검색·위치 없을 때 고치기·나눠 내기·택시·오늘 일정 보내기·준비물 확인·오프라인 준비·음식점 예약 앱·
// 영업시간 OSM·여권 만료·예약 시각 맞추기·숙소 없는 밤·동기화 상태. 값은 옛 백업·기기와 맞도록 Settings에 남겨 둔다
// 2026-12-14 늘 켜짐 (사용자 요청): 지금 일정으로 이동·체크아웃 시각·날씨 주의·시차·현지 공휴일·외교부 안전공지·
// 오프라인 준비(출발 전)·첫 여행 시작 안내, 이어서 미세먼지·자외선 안내·관광지 방문 집중률·
// 지난 일정 흐리게·다음 장소까지 거리·일출 일몰
// 2026-12-15 하루 돌아보기·여행 회고 카드는 하루 한 줄 기록(dayNote)과 합쳐 "여행 기록" 하나로 (사용자 결정)
// 2026-12-15 뺐다 (사용자 결정): 장소 맞춤 팁·여행지 소개·오늘의 한마디, 축제는 일정 추가 [축제·행사]와 마이 → 도시 축제만 남김
export const PLAN_FEATURES = [
  'planMapOpen',
  'nearbyWish',
  'lateNight',
  'planB',
  'flightDelay',
  'tripMode',
  'sunsetDark',
  'dayNote',
  'nextStopDayColor',
  'bestWalkTime',
  'daylightLeft',
  'shorterOrder',
  'leavePush',
  'meetup',
  'tripMark',
  'dayDistance',
  'luggageHold',
  'stationToStay',
  'rainHours',
  'groupChanges',
  'legSuggest',
  'airportNow',
  'embassyContacts',
  'airportBus',
  'dayLegMode',
  'jetLagPlan',
  'packAssignee',
  'conceptPacking',
  'customsCheck',
  'starNight',
  'outfitTip',
  'pastStamp',
] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

/** 설정 "일정"을 나눈 묶음 (사용자 요청 2026-11-03 — 항목이 많아져 카테고리로) */
export const PLAN_FEATURE_GROUPS: readonly { id: string; keys: readonly PlanFeature[] }[] = [
  // 2026-12-05 다시 나눔 (사용자 요청 — 실험실 22개가 정식이 되어 34 → 56개). 지금 6묶음: 화면 · 일정 만들기 · 준비 · 여행 중 · 알림 · 현지 정보
  {
    id: 'view',
    keys: ['planMapOpen', 'dayDistance', 'nextStopDayColor', 'sunsetDark', 'tripMark', 'pastStamp'],
  },
  {
    id: 'plan',
    keys: ['planB', 'shorterOrder', 'legSuggest', 'dayLegMode'],
  },
  {
    id: 'prep',
    keys: [
      'flightDelay',
      'airportNow',
      'airportBus',
      'jetLagPlan',
      'packAssignee',
      'conceptPacking',
      'customsCheck',
    ],
  },
  {
    id: 'trip',
    keys: ['tripMode', 'leavePush', 'meetup', 'dayNote'],
  },
  {
    id: 'notice',
    keys: ['nearbyWish', 'luggageHold', 'stationToStay', 'rainHours', 'lateNight', 'groupChanges'],
  },
  {
    id: 'local',
    keys: ['bestWalkTime', 'daylightLeft', 'embassyContacts', 'starNight', 'outfitTip'],
  },
];

/**
 * 아직 묻지 않은 기능 중 무작위 하나, 다 물었으면 null.
 * 이미 켜 둔 기능은 묻지 않는다 — 꺼진 것만 (사용자 요청 2026-12-13)
 */
export function nextPlanPrompt(
  seen: readonly string[],
  random: () => number = Math.random,
  isOn: (f: PlanFeature) => boolean = () => false,
): PlanFeature | null {
  const left = PLAN_FEATURES.filter((f) => !seen.includes(f) && !isOn(f));
  return left[Math.floor(random() * left.length)] ?? null;
}

/** 물어본 기록 합치기 — 기기끼리 덮어써도 한 번 물은 기능을 또 묻지 않게 */
export function mergePlanSeen(a: readonly PlanFeature[], b: readonly PlanFeature[]): PlanFeature[] {
  return [...new Set([...a, ...b])];
}

export const SETTINGS_DEFAULTS: Settings = {
  theme: 'system',
  fontScale: 0.9,
  timeFormat: '24h',
  haptics: true,
  directionsApp: 'ask',
  travelMode: 'transit',
  domesticMap: 'naver',
  timeStepMin: 15,
  dimPastItems: false,
  backupReminderDays: 14,
  fxFeeEnabled: false,
  fxFeePercent: 1.75,
  language: 'ko',
  startScreen: 'home',
  dateFormat: 'dot',
  planMapOpen: false,
  sunTimes: false,
  legDistance: false,
  compactList: false,
  nearbyWish: false,
  checkoutNotice: false,
  dayRecap: false,
  nowScroll: false,
  weatherMark: false,
  jetLag: false,
  localHoliday: false,
  lateNight: false,
  planB: false,
  placeTips: false,
  missingStay: false,
  airQuality: false,
  cityIntro: false,
  transitGuide: false,
  nearbyFind: false,
  arrivalRoute: false,
  offlineReady: false,
  safetyNotice: false,
  festivals: false,
  flightDelay: false,
  tripMode: false,
  routeMap: false,
  sunsetDark: false,
  dayNote: false,
  nextStopDayColor: false,
  phraseOfDay: false,
  bestWalkTime: false,
  daylightLeft: false,
  shorterOrder: false,
  bulkAdd: false,
  mapLink: false,
  splitBill: false,
  leavePush: false,
  todayShare: false,
  meetup: false,
  tripMark: false,
  restaurantReserve: false,
  bookingDrift: false,
  dayDistance: false,
  luggageHold: false,
  stationToStay: false,
  rainHours: false,
  offlinePrep: false,
  passportWarn: false,
  syncLine: false,
  tripRecap: false,
  savedToPlan: false,
  packCheck: false,
  taxiPick: false,
  cloneTrip: false,
  undatedTrip: false,
  pasteBooking: false,
  groupChanges: false,
  legSuggest: false,
  noPlaceFix: false,
  helpSearch: false,
  firstTripGuide: false,
  osmHours: false,
  airportNow: false,
  embassyContacts: false,
  crowdForecast: false,
  airportBus: false,
  cityEvents: false,
  dayLegMode: false,
  jetLagPlan: false,
  packAssignee: false,
  conceptPacking: false,
  customsCheck: false,
  starNight: false,
  outfitTip: false,
  pastStamp: false,
  quickButton: true,
  quickHoldPhoto: true,
  aiCats: ['food', 'cafe'],
  aiAnchor: 'text',
  planPromptSeen: [],
  planPromptV: 1,
};

const oneOf =
  <T>(...values: readonly T[]) =>
  (v: unknown): v is T =>
    values.includes(v as T);

/** 항목별 검사 */
const VALID: { [K in keyof Settings]: (v: unknown) => v is Settings[K] } = {
  theme: oneOf('light', 'dark', 'system'),
  fontScale: oneOf(0.81, 0.9, 0.99),
  timeFormat: oneOf('24h', '12h'),
  haptics: (v): v is boolean => typeof v === 'boolean',
  directionsApp: oneOf('naver', 'kakao', 'ask'),
  travelMode: oneOf('transit', 'walk', 'car'),
  domesticMap: oneOf('naver', 'kakao', 'ask'),
  timeStepMin: oneOf(5, 10, 15, 30),
  dimPastItems: (v): v is boolean => typeof v === 'boolean',
  backupReminderDays: (v): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 56 && v % 7 === 0,
  language: oneOf('ko', 'en'),
  startScreen: oneOf('home', 'ongoing', 'last'),
  dateFormat: oneOf('dot', 'korean'),
  planMapOpen: (v): v is boolean => typeof v === 'boolean',
  sunTimes: (v): v is boolean => typeof v === 'boolean',
  legDistance: (v): v is boolean => typeof v === 'boolean',
  compactList: (v): v is boolean => typeof v === 'boolean',
  nearbyWish: (v): v is boolean => typeof v === 'boolean',
  checkoutNotice: (v): v is boolean => typeof v === 'boolean',
  dayRecap: (v): v is boolean => typeof v === 'boolean',
  nowScroll: (v): v is boolean => typeof v === 'boolean',
  weatherMark: (v): v is boolean => typeof v === 'boolean',
  jetLag: (v): v is boolean => typeof v === 'boolean',
  localHoliday: (v): v is boolean => typeof v === 'boolean',
  lateNight: (v): v is boolean => typeof v === 'boolean',
  planB: (v): v is boolean => typeof v === 'boolean',
  placeTips: (v): v is boolean => typeof v === 'boolean',
  missingStay: (v): v is boolean => typeof v === 'boolean',
  airQuality: (v): v is boolean => typeof v === 'boolean',
  cityIntro: (v): v is boolean => typeof v === 'boolean',
  transitGuide: (v): v is boolean => typeof v === 'boolean',
  nearbyFind: (v): v is boolean => typeof v === 'boolean',
  arrivalRoute: (v): v is boolean => typeof v === 'boolean',
  offlineReady: (v): v is boolean => typeof v === 'boolean',
  safetyNotice: (v): v is boolean => typeof v === 'boolean',
  festivals: (v): v is boolean => typeof v === 'boolean',
  flightDelay: (v): v is boolean => typeof v === 'boolean',
  tripMode: (v): v is boolean => typeof v === 'boolean',
  routeMap: (v): v is boolean => typeof v === 'boolean',
  sunsetDark: (v): v is boolean => typeof v === 'boolean',
  dayNote: (v): v is boolean => typeof v === 'boolean',
  nextStopDayColor: (v): v is boolean => typeof v === 'boolean',
  phraseOfDay: (v): v is boolean => typeof v === 'boolean',
  bestWalkTime: (v): v is boolean => typeof v === 'boolean',
  daylightLeft: (v): v is boolean => typeof v === 'boolean',
  shorterOrder: (v): v is boolean => typeof v === 'boolean',
  bulkAdd: (v): v is boolean => typeof v === 'boolean',
  mapLink: (v): v is boolean => typeof v === 'boolean',
  splitBill: (v): v is boolean => typeof v === 'boolean',
  leavePush: (v): v is boolean => typeof v === 'boolean',
  todayShare: (v): v is boolean => typeof v === 'boolean',
  meetup: (v): v is boolean => typeof v === 'boolean',
  tripMark: (v): v is boolean => typeof v === 'boolean',
  restaurantReserve: (v): v is boolean => typeof v === 'boolean',
  bookingDrift: (v): v is boolean => typeof v === 'boolean',
  dayDistance: (v): v is boolean => typeof v === 'boolean',
  luggageHold: (v): v is boolean => typeof v === 'boolean',
  stationToStay: (v): v is boolean => typeof v === 'boolean',
  rainHours: (v): v is boolean => typeof v === 'boolean',
  offlinePrep: (v): v is boolean => typeof v === 'boolean',
  passportWarn: (v): v is boolean => typeof v === 'boolean',
  syncLine: (v): v is boolean => typeof v === 'boolean',
  tripRecap: (v): v is boolean => typeof v === 'boolean',
  savedToPlan: (v): v is boolean => typeof v === 'boolean',
  packCheck: (v): v is boolean => typeof v === 'boolean',
  taxiPick: (v): v is boolean => typeof v === 'boolean',
  cloneTrip: (v): v is boolean => typeof v === 'boolean',
  undatedTrip: (v): v is boolean => typeof v === 'boolean',
  pasteBooking: (v): v is boolean => typeof v === 'boolean',
  groupChanges: (v): v is boolean => typeof v === 'boolean',
  legSuggest: (v): v is boolean => typeof v === 'boolean',
  noPlaceFix: (v): v is boolean => typeof v === 'boolean',
  helpSearch: (v): v is boolean => typeof v === 'boolean',
  firstTripGuide: (v): v is boolean => typeof v === 'boolean',
  osmHours: (v): v is boolean => typeof v === 'boolean',
  airportNow: (v): v is boolean => typeof v === 'boolean',
  embassyContacts: (v): v is boolean => typeof v === 'boolean',
  crowdForecast: (v): v is boolean => typeof v === 'boolean',
  airportBus: (v): v is boolean => typeof v === 'boolean',
  cityEvents: (v): v is boolean => typeof v === 'boolean',
  dayLegMode: (v): v is boolean => typeof v === 'boolean',
  jetLagPlan: (v): v is boolean => typeof v === 'boolean',
  packAssignee: (v): v is boolean => typeof v === 'boolean',
  conceptPacking: (v): v is boolean => typeof v === 'boolean',
  customsCheck: (v): v is boolean => typeof v === 'boolean',
  starNight: (v): v is boolean => typeof v === 'boolean',
  outfitTip: (v): v is boolean => typeof v === 'boolean',
  pastStamp: (v): v is boolean => typeof v === 'boolean',
  quickButton: (v): v is boolean => typeof v === 'boolean',
  quickHoldPhoto: (v): v is boolean => typeof v === 'boolean',
  aiCats: (v): v is Settings['aiCats'] =>
    Array.isArray(v) &&
    v.length <= 3 &&
    new Set(v).size === v.length &&
    v.every((x) => x === 'food' || x === 'cafe' || x === 'play'),
  aiAnchor: oneOf('coords', 'lodging', 'text'),
  planPromptSeen: (v): v is PlanFeature[] =>
    Array.isArray(v) && v.every((x) => (PLAN_FEATURES as readonly unknown[]).includes(x)),
  planPromptV: oneOf(1),
  fxFeeEnabled: (v): v is boolean => typeof v === 'boolean',
  fxFeePercent: (v): v is number =>
    typeof v === 'number' && v >= 0 && v <= 10 && Math.abs(Math.round(v * 20) - v * 20) < 1e-9,
};

/** 저장된 값(무엇이든) → 올바른 설정. 모르는 키는 버리고, 틀린 값은 기본값 */
export function parseSettings(raw: unknown): Settings {
  const src0 = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  // 예전 글자 배율 (0.9 · 1 · 1.15 · 1.3) → 새 3단계 (2026-11-10): 예전 보통(1)은 새 보통(0.9),
  // 예전 크게·아주 크게는 새 크게(0.99). 예전 작게(0.9)는 값 그대로 새 보통 — 옛 백업·기기 설정도 읽힌다
  const legacy: Record<string, number> = { '1': 0.9, '1.15': 0.99, '1.3': 0.99 };
  const mapped = legacy[String(src0.fontScale)];
  const src = mapped !== undefined ? { ...src0, fontScale: mapped } : src0;
  const out = { ...SETTINGS_DEFAULTS };
  const current = src.planPromptV === 1;
  for (const key of Object.keys(VALID) as (keyof Settings)[]) {
    if (!current && (PLAN_FEATURES as readonly string[]).includes(key)) continue;
    // 설정에서 빠진 기능(늘 켜짐)이 물어본 기록에 남아 있어도 나머지 기록은 지킨다
    const v =
      key === 'planPromptSeen' && Array.isArray(src[key])
        ? (src[key] as unknown[]).filter((x) => (PLAN_FEATURES as readonly unknown[]).includes(x))
        : src[key];
    if (VALID[key](v)) (out as Record<keyof Settings, unknown>)[key] = v;
  }
  // 여행 기록 (2026-12-15): 하루 돌아보기·여행 회고 카드를 켜 두었으면 합친 기능(dayNote)도 켠다
  // 옮긴 뒤 옛 값은 끈다 — 남겨 두면 여행 기록을 꺼도 다시 읽을 때마다 켜진다
  if (current && (src.dayRecap === true || src.tripRecap === true)) {
    out.dayNote = true;
    out.dayRecap = false;
    out.tripRecap = false;
  }
  return out;
}

/** 기기마다 따로 두는 설정 (동기화 안 함, docs/12 §3.4) */
export const DEVICE_SETTINGS: readonly (keyof Settings)[] = ['theme', 'fontScale', 'haptics'];

/** 계정에 저장해 기기끼리 맞추는 설정 (나머지 전부) */
export const SYNCED_SETTINGS: readonly (keyof Settings)[] = (
  Object.keys(SETTINGS_DEFAULTS) as (keyof Settings)[]
).filter((k) => !DEVICE_SETTINGS.includes(k));

/** 계정에 올릴 부분만 (검사한 값) */
export function pickSynced(s: Settings): Partial<Settings> {
  return Object.fromEntries(SYNCED_SETTINGS.map((k) => [k, s[k]])) as Partial<Settings>;
}
