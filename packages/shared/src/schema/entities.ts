import * as z from 'zod/mini';
import { isLocalDate, toEpochDay } from '../date/localDate';
import {
  baseFields,
  CoordsSchema,
  IdSchema,
  IsoDateTimeSchema,
  LocalDateSchema,
  LocalTimeSchema,
  nonEmpty,
} from './common';

// 엔티티 정의: docs/04-data-model.md §3 (가계부 엔티티는 범위 제외)

/**
 * 여행 목적지. 도시·국가를 고르면 국가 코드·좌표·시간대가 함께 저장되어
 * 지도 중심, 장소 검색 범위, 추천 기준, 국내/해외 판단에 쓰인다.
 * custom = 목록에 없어 직접 입력한 이름 (좌표 없음)
 */
export const DestinationSchema = z.object({
  name: nonEmpty(60),
  kind: z.enum(['city', 'country', 'custom']),
  /** ISO 3166-1 alpha-2 (KR, JP …) */
  countryCode: z.optional(z.string().check(z.regex(/^[A-Z]{2}$/))),
  coords: z.optional(CoordsSchema),
  timezone: z.optional(z.string()),
});
export type Destination = z.infer<typeof DestinationSchema>;

/**
 * Plan B (실험실, 2026-11-03): 날짜마다 기본 일정 대신 쓸 대안 플랜과 그 조건.
 * 조건이 맞으면 그날은 이 플랜의 일정(item.planId)이 먼저 보인다. 직접 고른 플랜이 조건보다 먼저(기기마다)
 */
export const PLAN_CONDITION_TYPES = [
  'weather',
  'tempMax',
  'tempMin',
  'fatigue',
  'air',
  'weekday',
  'holiday',
] as const;
export const PLAN_WEATHER = ['rain', 'snow', 'clear', 'cloudy', 'storm'] as const;
export const PlanConditionSchema = z.object({
  type: z.enum(PLAN_CONDITION_TYPES),
  /** weather: 이 날씨 중 하나 */
  weather: z.optional(z.array(z.enum(PLAN_WEATHER)).check(z.maxLength(5))),
  /** tempMax·tempMin: 이상(gte)·이하(lte), fatigue: 이상만 */
  op: z.optional(z.enum(['gte', 'lte'])),
  /** 기온(°C) 또는 피로도(1~5) */
  value: z.optional(z.number().check(z.gte(-50), z.lte(60))),
  /** weekday: 0(일)~6(토) */
  days: z.optional(z.array(z.number().check(z.int(), z.gte(0), z.lte(6))).check(z.maxLength(7))),
});
export type PlanCondition = z.infer<typeof PlanConditionSchema>;

export const DayPlanSchema = z.object({
  id: IdSchema,
  date: LocalDateSchema,
  name: nonEmpty(30),
  /** all = 모두 맞을 때, any = 하나라도 맞을 때 */
  match: z.enum(['all', 'any']),
  conditions: z.array(PlanConditionSchema).check(z.maxLength(8)),
});
export type DayPlan = z.infer<typeof DayPlanSchema>;

/** 날짜 미정 여행의 날짜 칸 (아주 먼 날 — 늘 '다가오는' 여행) */
export const UNDATED_DATE = '2999-12-31';

export const TripSchema = z
  .object({
    ...baseFields,
    /**
     * 날짜 미정 여행 (실험실 "날짜 미정 여행", docs/35 B19②): 가고 싶은 곳만 모은다. 날짜 칸에는 UNDATED_DATE를 넣어
     * 날짜를 쓰는 기능(여행 모드·알림·자동 백업 등)이 저절로 건너뛰게 하고, 화면에는 "날짜 미정"으로 보인다
     */
    undated: z.optional(z.boolean()),
    title: nonEmpty(60),
    destinations: z.array(DestinationSchema).check(z.maxLength(10)),
    startDate: LocalDateSchema,
    endDate: LocalDateSchema,
    /** IANA 타임존 (예: Asia/Tokyo) */
    timezone: z.string().check(z.minLength(1)),
    cover: z.object({
      emoji: z.optional(z.string().check(z.maxLength(8))),
      /**
       * 이모지 대신 보여 줄 표시 (실험실, 2026-12-03): `icon:<이름>` 선 아이콘 · `stamp:<글자 1~3자>` 글자 도장.
       * emoji는 그대로 남겨 글로 보낼 때·옛 앱에서 쓴다. 없어도 되는 칸이라 옛 백업·기기와 호환
       */
      mark: z.optional(z.string().check(z.maxLength(16))),
      color: z.optional(z.string().check(z.regex(/^#[0-9A-Fa-f]{6}$/))),
    }),
    /** 앱 안 지도 (H1: auto = 국내 네이버 / 해외 구글) */
    mapProvider: z.optional(z.enum(['auto', 'naver', 'google'])),
    memo: z.optional(z.string().check(z.maxLength(2000))),
    archivedAt: z.optional(IsoDateTimeSchema),
    /** 앱이 샘플로 만든 여행 (홈 "샘플로 둘러보기"·실험실 샘플) — 사용 통계에서 뺀다 (2026-11-02) */
    sample: z.optional(z.boolean()),
    /** Plan B (실험실, 2026-11-03) — 날짜별 대안 플랜 */
    dayPlans: z.optional(z.array(DayPlanSchema).check(z.maxLength(100))),
    /** 하루 한 줄 기록 (실험실, 2026-11-10) — 날짜마다 한 줄, 기록 탭에서 모아 본다. 없어도 되는 칸이라 옛 백업·기기와 호환 */
    dayNotes: z.optional(
      z.array(z.object({ date: LocalDateSchema, text: nonEmpty(140) })).check(z.maxLength(60)),
    ),
  })
  .check(
    // 날짜 형식 오류는 각 필드에서 따로 알리므로 여기서는 둘 다 올바를 때만 비교
    z.refine(
      (t) =>
        !isLocalDate(t.startDate) ||
        !isLocalDate(t.endDate) ||
        toEpochDay(t.endDate) >= toEpochDay(t.startDate),
      {
        message: '종료일은 시작일과 같거나 뒤여야 해요',
        path: ['endDate'],
      },
    ),
  );
export type Trip = z.infer<typeof TripSchema>;

export const ITEM_KINDS = [
  'place',
  'food',
  'cafe',
  'shopping',
  'transport',
  'lodging',
  'activity',
  'note',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const PlaceRefSchema = z.object({
  name: z.optional(z.string().check(z.maxLength(100))),
  address: z.optional(z.string().check(z.maxLength(200))),
  coords: z.optional(CoordsSchema),
  coordsSource: z.optional(z.enum(['user', 'google', 'naver', 'kakao', 'osm'])),
  /** google 좌표는 30일이 지나면 다시 받는다 (Google 약관, docs/10 §2.1) */
  coordsFetchedAt: z.optional(IsoDateTimeSchema),
  googlePlaceId: z.optional(z.string()),
  naverPlaceUrl: z.optional(z.url()),
  externalUrl: z.optional(z.url()),
});

/** 음식점 예약 앱 (실험실 "음식점 예약 앱", 2026-12-04) */
export const RESERVE_APPS = ['naver', 'catchtable', 'tabling'] as const;
export type ReserveApp = (typeof RESERVE_APPS)[number];
const httpsUrl = z.string().check(z.maxLength(500), z.regex(/^https:\/\/[^\s]+$/));
/** 앱에서 복사해 붙여 둔 가게 링크 (https만) — 있으면 그 앱 예약 페이지를 바로 연다 */
export const ReserveLinksSchema = z.object({
  naver: z.optional(httpsUrl),
  catchtable: z.optional(httpsUrl),
  tabling: z.optional(httpsUrl),
});
export type ReserveLinks = z.infer<typeof ReserveLinksSchema>;

/** 앞 일정에서 이 일정까지 이동 수단 (사용자 요청 2026-12-06 — 일정 사이 [?]를 눌러 고른다) */
export const LEG_MODES = [
  'walk',
  'subway',
  'train',
  'car',
  'flight',
  'bus',
  'taxi',
  'bike',
  'other',
  // 이동 없음 (같은 건물 안 등, 2026-12-06 사용자 요청) — 거리에 넣지 않는다
  'none',
] as const;
export type LegMode = (typeof LEG_MODES)[number];

export const ItineraryItemSchema = z.object({
  ...baseFields,
  tripId: IdSchema,
  /** null = 아직 날짜를 정하지 않은 '가고 싶은 곳' */
  date: z.nullable(LocalDateSchema),
  /** 같은 날짜 안 정렬 키 (fractionalIndex) */
  order: z.string().check(z.minLength(1)),
  kind: z.enum(ITEM_KINDS),
  title: nonEmpty(100),
  startTime: z.optional(LocalTimeSchema),
  endTime: z.optional(LocalTimeSchema),
  timezone: z.optional(z.string()),
  place: z.optional(PlaceRefSchema),
  transport: z.optional(
    z.object({
      mode: z.enum(['walk', 'subway', 'bus', 'train', 'taxi', 'car', 'ferry', 'flight', 'other']),
      from: z.optional(z.string().check(z.maxLength(100))),
      to: z.optional(z.string().check(z.maxLength(100))),
    }),
  ),
  bookingId: z.optional(IdSchema),
  url: z.optional(z.url()),
  memo: z.optional(z.string().check(z.maxLength(2000))),
  /** 여행 중 "다녀옴" 체크 */
  done: z.optional(z.boolean()),
  /** 지난 일정에 남긴 방문 기록 (2026-10-26): visited = 방문(done도 true), skipped = 미방문 */
  visit: z.optional(z.enum(['visited', 'skipped'])),
  /** Plan B (2026-11-03): 대안 플랜 소속 (없으면 기본 일정) — trip.dayPlans[].id */
  planId: z.optional(IdSchema),
  /** 모이는 곳·시각 (docs/27 E2, 2026-11-25) — 여행 모드 카드에 크게 */
  meetup: z.optional(z.boolean()),
  /** 맛집 일정: 음식점 예약 앱 링크 (2026-12-04) */
  reserveLinks: z.optional(ReserveLinksSchema),
  /** 연결한 예약과 날짜·시각이 달라도 그대로 두기로 한 예약 시각 "YYYY-MM-DD HH:mm" (docs/35 B5) */
  bookingDriftOk: z.optional(z.string().check(z.maxLength(40))),
  /** 앞 일정에서 이 일정까지 이동 수단 (2026-12-06) — 없으면 아직 안 고름. 2026-12-07부터 legModes[0]과 같게 (예전 앱용) */
  legMode: z.optional(z.enum(LEG_MODES)),
  /** 고른 이동 수단들 (2026-12-07) — 대중교통(버스·지하철·기차)은 여러 개, 나머지는 하나 */
  legModes: z.optional(z.array(z.enum(LEG_MODES)).check(z.minLength(1), z.maxLength(3))),
});
export type ItineraryItem = z.infer<typeof ItineraryItemSchema>;

const BookingPointSchema = z.object({
  date: LocalDateSchema,
  time: z.optional(LocalTimeSchema),
  timezone: z.optional(z.string()),
  place: z.optional(z.string().check(z.maxLength(100))),
  /** 장소 검색으로 고른 역·터미널·렌터카 지점 좌표 (2026-11-02) — 길찾기·지도 */
  coords: z.optional(CoordsSchema),
  /** 고른 역·터미널 주소 (2026-11-03, 역 고르면 자동으로) — 길찾기 */
  address: z.optional(z.string().check(z.maxLength(200))),
});

export const BookingSchema = z.object({
  ...baseFields,
  tripId: IdSchema,
  // transfer = 공항 픽업·드랍 (2026-10-25 추가)
  kind: z.enum([
    'flight',
    'lodging',
    'restaurant',
    'train',
    'car',
    'transfer',
    'tour',
    'ticket',
    'other',
  ]),
  title: nonEmpty(100),
  confirmationNo: z.optional(z.string().check(z.maxLength(60))),
  provider: z.optional(z.string().check(z.maxLength(60))),
  start: BookingPointSchema,
  end: z.optional(BookingPointSchema),
  details: z.optional(
    z.object({
      flightNo: z.optional(z.string().check(z.maxLength(20))),
      seat: z.optional(z.string().check(z.maxLength(20))),
      /** 항공: 출발 터미널 */
      terminal: z.optional(z.string().check(z.maxLength(20))),
      /** 항공: 도착 터미널 (2026-10-24 추가, 없어도 됨) */
      arrivalTerminal: z.optional(z.string().check(z.maxLength(20))),
      address: z.optional(z.string().check(z.maxLength(200))),
      phone: z.optional(z.string().check(z.maxLength(40))),
      roomType: z.optional(z.string().check(z.maxLength(60))),
      /** 숙소 조식 포함 (2026-10-26 추가) — breakfastDates가 없으면 모든 아침 */
      breakfast: z.optional(z.boolean()),
      /** 조식이 있는 아침 날짜 (체크인 다음 날 ~ 체크아웃 날 중) */
      breakfastDates: z.optional(z.array(LocalDateSchema).check(z.maxLength(60))),
      /** 음식점·픽업 예약 인원 */
      partySize: z.optional(z.number().check(z.gte(1), z.lte(99))),
      /** 픽업(공항 → 숙소) / 드랍(숙소 → 공항) */
      direction: z.optional(z.enum(['pickup', 'drop'])),
      // ── 2026-10-28 종류별 추가 칸 (사용자 요청 — 종류에 필요한 칸만 화면에 보인다) ──
      /** 항공: 수하물 허용량 ("위탁 23kg · 기내 7kg") */
      baggage: z.optional(z.string().check(z.maxLength(60))),
      /** 무료 취소 마감일 */
      cancelBy: z.optional(LocalDateSchema),
      /** 결제 상태 — 금액은 저장하지 않는다 (가계부 제외) */
      payment: z.optional(z.enum(['paid', 'onsite'])),
      /** 투어·픽업: 만나는 곳 */
      meetingPoint: z.optional(z.string().check(z.maxLength(100))),
      /** 바우처·확인서 링크 (https만) */
      voucherUrl: z.optional(z.string().check(z.maxLength(500), z.regex(/^https:\/\/[^\s]+$/))),
      /** 렌터카: 보험 메모 ("완전자차") */
      insurance: z.optional(z.string().check(z.maxLength(60))),
      /** 렌터카: 차종·차량번호 (2026-11-02 — 빠른 메뉴에 크게) */
      carModel: z.optional(z.string().check(z.maxLength(40))),
      plate: z.optional(z.string().check(z.maxLength(20))),
    }),
  ),
  /** "결제 완료 ₩320,000" 같은 자유 메모 (금액 계산 없음) */
  priceNote: z.optional(z.string().check(z.maxLength(100))),
  /** 일정표에 처음 한 번 넣은 시각 (2026-10-26) — 있으면 다시 넣지 않는다 */
  plannedAt: z.optional(IsoDateTimeSchema),
  /**
   * 기존 일정에 연결한 투어·티켓 (2026-11-26 사용자 요청): 그 일정(item.bookingId도 이 예약)은 이름·시간·장소를 그대로 둔다.
   * 예약을 고쳐도 일정을 덮어쓰지 않고, 예약을 지워도 그 일정은 남는다
   */
  attachedItemId: z.optional(IdSchema),
  /** 음식점 예약: 예약 앱 링크 (2026-12-04) */
  reserveLinks: z.optional(ReserveLinksSchema),
  memo: z.optional(z.string().check(z.maxLength(2000))),
});
export type Booking = z.infer<typeof BookingSchema>;

export const ChecklistItemSchema = z.object({
  ...baseFields,
  tripId: IdSchema,
  // essentials = 나라별 필수 항목 체크 (docs/19, 2026-10-25 추가 — text에 "나라:항목" 키)
  list: z.enum(['packing', 'todo', 'essentials']),
  category: z.optional(z.string().check(z.maxLength(30))),
  text: nonEmpty(100),
  checked: z.boolean(),
  order: z.string().check(z.minLength(1)),
  // ── 2026-10-27 개인별 준비 목록 (사용자 요청) ──
  /** 만든 사람 (서버가 동기화로 내려줄 때 채움 — 기기에서 보내도 무시) */
  ownerId: z.optional(z.string().check(z.maxLength(64))),
  /** 준비물만: 일행에게 공유 중 */
  shared: z.optional(z.boolean()),
  /** 처음 공유한 시각 — 공유를 끄면 일행 기기에서도 숨기도록 계속 내려준다 */
  sharedAt: z.optional(IsoDateTimeSchema),
  /**
   * 필수 항목 직접 추가(category 'custom')만: 일행이 공유한 항목을 내 목록에 받은 것이면 그 원본 id (2026-12-03).
   * 받은 뒤에는 내 것 — 체크·이름·삭제가 내 목록에만 적용된다
   */
  sourceId: z.optional(IdSchema),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

/**
 * 내 일정 표시 (2026-11-25 사용자 요청 "개인별로 달라야 하는 것은 계정별로"): 방문·미방문·다녀옴.
 * 공유 여행이어도 **나만** 보고 동기화한다 (서버가 다른 사람에게 내려주지 않음). 한 사람·일정마다 한 줄
 */
export const ItemMarkSchema = z.object({
  ...baseFields,
  tripId: IdSchema,
  itemId: IdSchema,
  visit: z.optional(z.enum(['visited', 'skipped'])),
  done: z.optional(z.boolean()),
});
export type ItemMark = z.infer<typeof ItemMarkSchema>;

/** 내 하루 한 줄 기록 (2026-11-25, 예전에는 여행의 dayNotes — 일행이 함께 봤다) */
export const DayNoteSchema = z.object({
  ...baseFields,
  tripId: IdSchema,
  date: LocalDateSchema,
  text: nonEmpty(140),
});
export type DayNote = z.infer<typeof DayNoteSchema>;

export const SavedPlaceSchema = z.object({
  ...baseFields,
  name: nonEmpty(100),
  kind: z.enum(ITEM_KINDS),
  address: z.optional(z.string().check(z.maxLength(200))),
  coords: z.optional(CoordsSchema),
  coordsSource: z.optional(z.enum(['user', 'google', 'naver', 'kakao', 'osm'])),
  coordsFetchedAt: z.optional(IsoDateTimeSchema),
  googlePlaceId: z.optional(z.string()),
  naverPlaceUrl: z.optional(z.url()),
  cityTag: z.optional(z.string().check(z.maxLength(40))),
  /** 나라 코드 (2026-10-26): 저장 탭 나라별 칸, 일정 세울 때 그 나라 장소만 보여 주기 */
  countryCode: z.optional(z.string().check(z.regex(/^[A-Z]{2}$/))),
  memo: z.optional(z.string().check(z.maxLength(2000))),
  /** 샘플로 만든 장소 — 사용 통계에서 뺀다 (2026-11-02) */
  sample: z.optional(z.boolean()),
});
export type SavedPlace = z.infer<typeof SavedPlaceSchema>;
/** 한 사람이 저장할 수 있는 장소 수 (사용자 결정 2026-10-26) — 기기와 서버가 같이 지킨다 */
export const SAVED_PLACES_MAX = 200;

/** 준비물·할 일 템플릿 (여행과 무관, 사용자가 이름 수정·추가·삭제) */
export const ChecklistTemplateSchema = z.object({
  ...baseFields,
  list: z.enum(['packing', 'todo']),
  name: nonEmpty(40),
  items: z
    .array(
      z.object({
        text: nonEmpty(100),
        category: z.optional(z.string().check(z.maxLength(30))),
      }),
    )
    .check(z.maxLength(300)),
  order: z.string().check(z.minLength(1)),
});
export type ChecklistTemplate = z.infer<typeof ChecklistTemplateSchema>;
