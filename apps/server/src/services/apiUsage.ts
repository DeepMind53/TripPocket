import type { Db } from '../db/database';

/**
 * 외부 API 사용량 기록·자동 중지 (관리자 "API 사용량" 화면). 앱이 부르는 외부 API는 **모두** 여기 등록한다.
 * - 날짜별로 센다. 날짜는 그 API가 무료량을 다시 채우는 시간대 기준 (Google = 미국 태평양, 카카오 = 한국 …)
 * - 무료 사용량을 아는 API는 그 95%에서 자동으로 멈춘다(남은 5%): 월 한도(freeMonthly)와 하루 한도(freeDaily) 각각.
 *   관리자가 상한을 바꿀 수 있다
 * - 관리자가 언제든 수동으로 멈추고 다시 켤 수 있다 (pausable: false인 로그인·프록시 제외 — 멈추면 앱 자체가 안 됨)
 * - 브라우저에서 바로 부르는 API(browser: true)는 routes/usage.ts로 허용 여부를 묻고 사용을 알린다
 * 무료 사용량 수치 근거·확인일: docs/code-map.md §3 "API 사용량"
 */
export type ApiId =
  | 'google_places_search'
  | 'google_places_details'
  | 'google_places_local'
  | 'google_autocomplete'
  | 'google_details_basic'
  | 'google_routes'
  | 'google_routes_traffic'
  | 'google_static_maps'
  | 'geoapify'
  | 'openfreemap'
  | 'google_maps_js'
  | 'naver_maps_js'
  | 'kakao_maps_js'
  | 'kakao_map'
  | 'kakao_keyword'
  | 'kakao_category'
  | 'naver_search'
  | 'gemini'
  | 'workers-ai'
  | 'groq'
  | 'exim'
  | 'aviationstack'
  | 'icn_flights'
  | 'kac_flights'
  | 'kac_flight_status'
  | 'mofa_entry'
  | 'mofa_safety'
  | 'kdca_quarantine'
  | 'icn_parking'
  | 'kac_parking'
  | 'mofa_missions'
  | 'mofa_contacts'
  | 'tourapi'
  | 'airkorea'
  | 'airlabs'
  | 'overpass'
  | 'google_vision'
  | 'google_vision_landmark'
  | 'google_vision_labels'
  | 'azure_read'
  | 'open_meteo'
  | 'nager_date'
  | 'jsdelivr'
  | 'frankfurter'
  | 'wikipedia'
  | 'wikivoyage'
  | 'google_places_rating'
  | 'mois_restaurants'
  | 'agoda_lookup'
  | 'serpapi_hotels'
  | 'oauth_kakao'
  | 'oauth_google'
  | 'cf_functions'
  | 'web_push'
  | 'gdacs'
  | 'usgs'
  | 'mofa_alert'
  | 'kma_warning'
  | 'jma'
  | 'nws'
  | 'cwa'
  | 'eccc'
  | 'hko'
  | 'meteoalarm'
  | 'korail_train'
  | 'ferry_status'
  | 'icn_departure_t1'
  | 'icn_departure_t2'
  | 'icn_baggage'
  | 'kac_process_time'
  | 'kac_congestion'
  | 'kma_beach'
  | 'kto_crowd'
  | 'icn_bus'
  | 'kac_bus';

type Tz = 'UTC' | 'America/Los_Angeles' | 'Asia/Seoul';

export interface ApiDef {
  id: ApiId;
  /** paid = 결제 수단이 연결돼 무료 사용량을 넘으면 요금이 나갈 수 있음 / free = 넘으면 막힐 뿐 (나중에 유료로 바뀔 수 있음) */
  group: 'paid' | 'free';
  /** 무료 월 사용량 (호출 수) */
  freeMonthly?: number;
  /** 무료 하루 사용량 (호출 수, 공식 수치가 토큰 단위면 이 앱 기준으로 환산한 보수적 값) */
  freeDaily?: number;
  /** 무료량이 다시 채워지는 시간대 */
  tz: Tz;
  /** false = 수동 중지 불가 (로그인·홈 서버 프록시) */
  pausable?: false;
  /** 브라우저에서 바로 부름 */
  browser?: true;
  /** 월 무료량을 함께 쓰는 묶음 (예: 카카오맵 API 전체 합산). 부를 때 묶음도 세고, 묶음이 멈추면 같이 멈춘다 */
  pool?: ApiId;
  /** 묶음 전용 항목 (직접 부르지 않음 — 관리자 화면에서 합산·중지) */
  poolOnly?: true;
  /** 서비스 회사가 공지한 종료일 (YYYY-MM-DD) — 관리자 화면에 미리 알림, 그 전에 다른 것으로 옮긴다 */
  retires?: string;
}

export const APIS: readonly ApiDef[] = [
  // ── 과금 가능 ──
  // Google Maps Platform (결제 계정 연결됨) — 2025-03부터 SKU별 월 무료: Essentials 1만·Pro 5천·Enterprise 1천.
  // 검색 = Text Search Pro(이름·주소·좌표·지도 링크), 상세 = Place Details Enterprise(평점·영업시간), 지도 = Dynamic Maps(Essentials)
  { id: 'google_places_search', group: 'paid', freeMonthly: 5000, tz: 'America/Los_Angeles' },
  { id: 'google_places_details', group: 'paid', freeMonthly: 1000, tz: 'America/Los_Angeles' },
  // AI 추천 정확도 높이기의 평점·리뷰 수 (rating·userRatingCount = Place Details Enterprise, 가격표 2026-12-17 확인:
  // SKU마다 월 1,000회 무료, 넘으면 1,000회당 $20). 장소 상세와 같은 SKU라 묶어서 센다 → 둘을 합쳐 95%에서 자동 중지
  {
    id: 'google_places_rating',
    group: 'paid',
    freeMonthly: 1000,
    tz: 'America/Los_Angeles',
    pool: 'google_places_details',
  },
  // 택시용 현지어 이름 (Place Details Pro, 무료 월 5,000회) — docs/20 G4
  { id: 'google_places_local', group: 'paid', freeMonthly: 5000, tz: 'America/Los_Angeles' },
  // 백업 (docs/23, 사용자 결정 2026-10-26): 검색(Text Search)이 이번 달 무료량을 다 쓰면 자동완성 + 상세 Essentials.
  // Autocomplete Requests 월 1만·Place Details Essentials 월 1만 무료 (가격표 2026-10-23 갱신판) — 무료량 안에서만
  { id: 'google_autocomplete', group: 'paid', freeMonthly: 10000, tz: 'America/Los_Angeles' },
  { id: 'google_details_basic', group: 'paid', freeMonthly: 10000, tz: 'America/Los_Angeles' },
  // 출발 시각(실험실, 2026-10-26): Routes API Compute Routes Essentials 월 1만 무료 — 걷기·대중교통 2건씩
  { id: 'google_routes', group: 'paid', freeMonthly: 10000, tz: 'America/Los_Angeles' },
  // 차 길 교통 반영 (2026-12-15 사용자 요청 "무료까지만"): Compute Routes Pro(TRAFFIC_AWARE) 월 5,000 무료 —
  // 무료량 95%에서 자동 중지되면 Essentials(막힘 없는 시간)로. 한국은 Google 차 길이 없어 쓰이지 않는다
  { id: 'google_routes_traffic', group: 'paid', freeMonthly: 5000, tz: 'America/Los_Angeles' },
  // 일정표 상세 출력의 일차 지도 (2026-11-25): Maps Static API Essentials 월 10,000장 무료 (2025-03 요금 기준)
  { id: 'google_static_maps', group: 'paid', freeMonthly: 10000, tz: 'America/Los_Angeles' },
  // 영수증 글자 인식 (ADR-0012, 2026-11-11): Cloud Vision Document Text Detection 월 1,000장 무료, 넘으면 1,000장당 $1.50
  { id: 'google_vision', group: 'paid', freeMonthly: 1000, tz: 'America/Los_Angeles' },
  // 사진 속 장소·사진 분류 (2026-11-11 실험실): 기능마다 월 1,000장 따로 무료, 넘으면 1,000장당 $1.50
  { id: 'google_vision_landmark', group: 'paid', freeMonthly: 1000, tz: 'America/Los_Angeles' },
  { id: 'google_vision_labels', group: 'paid', freeMonthly: 1000, tz: 'America/Los_Angeles' },
  {
    id: 'google_maps_js',
    group: 'paid',
    freeMonthly: 10000,
    tz: 'America/Los_Angeles',
    browser: true,
  },
  // 네이버 지도 (NCP Maps Web Dynamic Map): 대표 계정만 무료 이용량, 넘으면 과금.
  // 콘솔 확인(2026-10-24, 대표 계정): 하루·월 모두 600만 회
  {
    id: 'naver_maps_js',
    group: 'paid',
    freeMonthly: 6_000_000,
    freeDaily: 6_000_000,
    tz: 'Asia/Seoul',
    browser: true,
  },
  // 카카오맵 REST API (developers.kakao.com 쿼터 문서, 2026-10-24 확인): API마다 하루 무료 쿼터, 넘으면 건당 요금.
  // 모든 카카오맵 API 합산 월 300만 건 무료. 무료 쿼터는 개발자 계정에서 처음 활성화한 앱에만 (이 앱 = 제공받음)
  { id: 'kakao_map', group: 'paid', freeMonthly: 3_000_000, tz: 'Asia/Seoul', poolOnly: true },
  // 카카오 지도 Web(JavaScript) SDK (쿼터 문서 2026-10-28 확인): 하루 30만 건 무료, 월은 카카오맵 합산,
  // 넘으면 0.1원/건 (유료 API를 켰을 때만). 국내 앱 안 지도를 카카오로 고른 경우
  {
    id: 'kakao_maps_js',
    group: 'paid',
    freeDaily: 300_000,
    tz: 'Asia/Seoul',
    pool: 'kakao_map',
    browser: true,
  },
  // 키워드로 장소 검색 (장소 검색·AI 추천): 하루 10만, 넘으면 2원/건
  { id: 'kakao_keyword', group: 'paid', freeDaily: 100000, tz: 'Asia/Seoul', pool: 'kakao_map' },
  // 카테고리로 장소 검색 (가까운 지하철역): 하루 10만, 넘으면 2원/건
  { id: 'kakao_category', group: 'paid', freeDaily: 100000, tz: 'Asia/Seoul', pool: 'kakao_map' },
  // NAVER API HUB 검색: 지금은 한시적 무료(월 77.5만 회, 넘으면 차단), 유료 전환은 사전 공지 예정 → 미리 관리.
  // 하루 한도는 옛 개발자센터 기준(2.5만)으로 보수적으로
  { id: 'naver_search', group: 'paid', freeMonthly: 775000, freeDaily: 25000, tz: 'Asia/Seoul' },
  // ── 무료 (결제 수단 없음 → 넘으면 거절될 뿐) ──
  // Gemini 무료 등급(결제 없는 프로젝트): Flash-Lite 하루 500~1,000회, 태평양 자정에 초기화
  { id: 'gemini', group: 'free', freeDaily: 500, tz: 'America/Los_Angeles' },
  // 영수증 백업 (ADR-0012): Azure AI Vision Read F0 — 월 5,000건·분당 20건 무료, 넘으면 막힐 뿐 (무료 등급)
  // Image Analysis 4.0은 2028-09-25 종료 예정 (Microsoft Learn 공지, 2026-11-11 확인) — 그 전에 다른 읽기 서비스로 옮긴다
  { id: 'azure_read', group: 'free', freeMonthly: 5000, tz: 'UTC', retires: '2028-09-25' },
  // Workers AI 무료 플랜: 하루 1만 Neurons(UTC 자정) ≈ 이 앱 분석 약 50회. 유료 플랜으로 올리면 과금되므로 하루 상한 유지
  { id: 'workers-ai', group: 'free', freeDaily: 50, tz: 'UTC' },
  // Groq 무료: 하루 1,000회 (조직 단위)
  { id: 'groq', group: 'free', freeDaily: 1000, tz: 'UTC' },
  // 한국수출입은행 환율: 하루 1,000회
  { id: 'exim', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // AviationStack 무료: 월 100회(넘으면 거절, 결제 수단 없음) — 편명으로 항공편 불러오기
  // 하루 제한 없이 월 100회만 (사용자 결정 2026-10-25) — 95회에서 자동 중지
  { id: 'aviationstack', group: 'free', freeMonthly: 100, tz: 'UTC' },
  // 공공데이터포털 공항 운항 정보 (2026-11-02): 인천 개발계정 하루 500, 한국공항공사 개발계정 하루 5,000
  { id: 'icn_flights', group: 'free', freeDaily: 500, tz: 'Asia/Seoul' },
  { id: 'kac_flights', group: 'free', freeDaily: 5000, tz: 'Asia/Seoul' },
  // 한국공항공사 운항정보 조회 (2026-12-14): 지방 공항 편 3일 전~6일 후, 어제~내일 게이트·수하물 수취대
  { id: 'kac_flight_status', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  // 무료 API 2·3단계 (docs/26, 2026-11-03) — 공공데이터포털 개발계정(하루 1,000 안팎, 서비스마다 활용신청), AirLabs 무료(월 1,000)
  { id: 'mofa_entry', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'mofa_safety', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // 질병관리청 검역관리지역 (2026-12-12 실험실): 개발계정 하루 1,000 — 전체 목록을 하루 한 번만 받는다
  { id: 'kdca_quarantine', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // 외교부 재외공관 정보 (docs/34 §4.4 K6): 개발계정 하루 1만 건, 나라마다 하루 한 번 서버 캐시
  { id: 'mofa_missions', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  // 외교부 국가·지역별 현지연락처 (경찰·구급·병원): 같은 조건, 공관과 함께 부른다
  { id: 'mofa_contacts', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  { id: 'tourapi', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'airkorea', group: 'free', freeDaily: 500, tz: 'Asia/Seoul' },
  { id: 'airlabs', group: 'free', freeMonthly: 1000, tz: 'UTC' },
  // Geoapify 무료 플랜: 하루 3,000 크레딧(요청 1건 = 1), 상업 이용 가능, 결제 수단 없음 — Google 다음 백업 (검색·택시 카드)
  // 초기화 시간대는 공식 문서에 없어 UTC로 셈 (95%에서 멈추니 여유 있음)
  { id: 'geoapify', group: 'free', freeDaily: 3000, tz: 'UTC' },
  // OpenFreeMap 지도 타일 (키·한도 없음, 기부 운영) — Google·네이버 지도를 못 쓸 때 MapLibre로. 기록만
  { id: 'openfreemap', group: 'free', tz: 'UTC', browser: true },
  // OpenStreetMap Overpass: 정해진 하루 횟수 없음 — 권장 "하루 약 1만 회 미만", 넘치면 IP별 429 (2026-12-20 다시 확인).
  // 역 찾기·쉬는 날 확인이 함께 쓴다. 권장치의 1/10로 (사용자 결정 2026-12-20, 그전 100은 쉬는 날 확인으로 하루 95회까지 참)
  { id: 'overpass', group: 'free', freeDaily: 1000, tz: 'UTC' },
  // 브라우저: Open-Meteo 날씨(비상업 무료, IP당 하루 1만), Nager.Date 공휴일(제한 없음), jsDelivr(대만 공휴일·환율 보조)
  { id: 'open_meteo', group: 'free', freeDaily: 10000, tz: 'UTC', browser: true },
  { id: 'nager_date', group: 'free', tz: 'UTC', browser: true },
  { id: 'jsdelivr', group: 'free', tz: 'UTC', browser: true },
  // Frankfurter(유럽중앙은행 환율, 키·한도 없음) — 환율 보조 2번째 (docs/26 C1, 2026-11-03). 기록만
  { id: 'frankfurter', group: 'free', tz: 'UTC', browser: true },
  // 위키백과 REST 요약(키 없음, 예의상 초당 몇 번) — 여행지 소개 (docs/26 A4). 서버가 30일 저장해 하루 수백 회면 충분
  { id: 'wikipedia', group: 'free', freeDaily: 5000, tz: 'UTC' },
  // Wikivoyage(키 없음, 위키백과와 같은 예의 규칙) — AI 추천 정확도 높이기의 해외 확인 출처 (2026-12-17). 문서는 하루 보관
  { id: 'wikivoyage', group: 'free', freeDaily: 2000, tz: 'UTC' },
  // 행정안전부 식품 인허가 (일반음식점·휴게음식점, 공공데이터포털 같은 키·서비스마다 활용신청) — 국내 폐업 확인 (2026-12-17).
  // 개발 계정 하루 한도가 문서에 없어 보수적으로 1,000
  { id: 'mois_restaurants', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // 아고다 숙소 자동 찾기 (docs/28 §4.2, ADR-0010): 공개 API가 아니라 스스로 정한 하루 100회 — 사이트 부담·차단 위험을 줄인다
  { id: 'agoda_lookup', group: 'free', freeDaily: 100, tz: 'Asia/Seoul' },
  // SerpApi 무료 플랜 (serpapi.com 계정 확인 2026-11-09): 월 250회, 시간당 250회, 결제 수단 없음 → 넘으면 거절될 뿐.
  // 구글 호텔 참고 가격 (docs/28 §4.3) — 검색 1번에 최대 2회. 같은 조건은 서버가 6시간 재사용
  { id: 'serpapi_hotels', group: 'free', freeMonthly: 250, tz: 'UTC' },
  // 로그인(토큰 교환·프로필) — 무료, 멈추면 로그인 불가라 기록만
  { id: 'oauth_kakao', group: 'free', tz: 'Asia/Seoul', pausable: false },
  { id: 'oauth_google', group: 'free', tz: 'UTC', pausable: false },
  // Cloudflare Pages Functions (무료 플랜 하루 10만 요청, 넘으면 오류 — 과금 없음). 홈 서버까지 온 요청만 센다(화면 이동 제외)
  { id: 'cf_functions', group: 'free', freeDaily: 100000, tz: 'UTC', pausable: false },
  // 웹 푸시 알림 (브라우저 회사 푸시 서버 — 무료·한도 없음). 기록만, 멈추면 알림만 안 감
  { id: 'web_push', group: 'free', tz: 'UTC' },
  // 여행지 특보 (docs/24, ADR-0008) — 서버가 출처마다 10분(외교부 3시간)에 한 번만 받는다 (사용자 수와 무관)
  // GDACS(UN·EU)·USGS 지진: 키·공식 한도 없음 → 기록만
  { id: 'gdacs', group: 'free', tz: 'UTC' },
  { id: 'usgs', group: 'free', tz: 'UTC' },
  // 외교부 여행경보·특별여행주의보 (공공데이터포털): 개발 계정 서비스마다 하루 1만 건 — 둘을 합쳐 세므로 1만으로
  { id: 'mofa_alert', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  // 나라 기상청 특보 (docs/24 §7) — 10분 보관. 기상청 특보(공공데이터포털): 하루 1만 건
  { id: 'kma_warning', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  // 일본 기상청 bosai JSON·미국 기상청 api.weather.gov: 키·공식 한도 없음 → 기록만
  { id: 'jma', group: 'free', tz: 'UTC' },
  { id: 'nws', group: 'free', tz: 'UTC' },
  // 대만 중앙기상서 오픈데이터: 무료 회원 키, 공식 한도 안내 없음 → 기록만
  { id: 'cwa', group: 'free', tz: 'UTC' },
  // 캐나다 환경부 경보 (api.weather.gc.ca): 키·공식 한도 없음 → 기록만
  { id: 'eccc', group: 'free', tz: 'UTC' },
  // 홍콩 천문대 오픈데이터·유럽 MeteoAlarm 피드 (docs/34 §4.1·4.2): 키·공식 한도 없음 → 기록만
  { id: 'hko', group: 'free', tz: 'UTC' },
  { id: 'meteoalarm', group: 'free', tz: 'UTC' },
  // 국내 교통 운행 상태 (실험실, 2026-12-12) — 공공데이터포털 개발 계정 하루 한도.
  // 코레일 열차운행정보 1만 건(같은 열차·날짜 5분 보관), 여객선 운항상태 100건(날짜마다 30분에 한 번, 모두 나눠 씀)
  { id: 'korail_train', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  { id: 'ferry_status', group: 'free', freeDaily: 100, tz: 'Asia/Seoul' },
  // 출발 날 공항 지금 정보 (docs/33 §2.1 K1, 2026-12-12) — 공공데이터포털 개발계정 하루 한도.
  // 인천 출국장 T1·T2(2분 보관)·편명별 카운터(10분 보관) 1,000, 한국공항공사 소요시간·혼잡도(5분 보관) 5,000
  { id: 'icn_departure_t1', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'icn_departure_t2', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'icn_baggage', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'kac_process_time', group: 'free', freeDaily: 5000, tz: 'Asia/Seoul' },
  { id: 'kac_congestion', group: 'free', freeDaily: 5000, tz: 'Asia/Seoul' },
  // 공공데이터포털 국내 실험실 (2026-12-12) — 개발 계정 하루 한도. 서버가 코드·날짜별로 잠깐 보관
  // 기상청 전국 해수욕장 날씨(15102239): 하루 1만 건
  { id: 'kma_beach', group: 'free', freeDaily: 10000, tz: 'Asia/Seoul' },
  // 한국관광공사 관광지 집중률 방문자 추이 예측(15128555): 하루 1,000건 — 시군구마다 하루 한 번
  { id: 'kto_crowd', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // 공항 버스: 인천국제공항공사 버스정보(15095045)·한국공항공사 전국공항 버스노선(15158690) — 개발 계정 하루 1,000으로 셈.
  // 공항마다 7일 보관이라 한 주에 15번 남짓
  { id: 'icn_bus', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'kac_bus', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  // 공항 주차: 인천국제공항공사 주차 정보·한국공항공사 전국공항 실시간 주차정보(15158681) — 개발 계정 하루 1,000, 5분 보관
  { id: 'icn_parking', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
  { id: 'kac_parking', group: 'free', freeDaily: 1000, tz: 'Asia/Seoul' },
];

/** 무료량의 95%(남은 5%)에서 자동 중지 (사용자 결정 2026-10-27, 전에는 90%) */
const AUTO_RATIO = 0.95;
const def = (id: ApiId) => APIS.find((a) => a.id === id)!;
/** 그 API 시간대의 오늘 날짜 YYYY-MM-DD */
const dayIn = (tz: Tz, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
const day = (id: ApiId) => dayIn(def(id).tz);
const month = (id: ApiId) => day(id).slice(0, 7);

/** 관리자가 멈춘 API — 호출하려던 쪽이 잡아서 "지금은 쓸 수 없음"으로 처리 */
export class ApiPaused extends Error {
  constructor(readonly api: ApiId) {
    super(`api_paused:${api}`);
  }
}

let db: Db | null = null;
/** 서버 시작 때 한 번 (app.ts). 시험에서 DB 없이 서비스 함수를 부를 때는 기록하지 않고 늘 허용 */
export function initApiUsage(d: Db): void {
  db = d;
}

interface Control {
  paused: boolean;
  /** 이번 달 자동 중지 상한 */
  autoLimit: number | null;
  /** 오늘 자동 중지 상한 */
  dailyLimit: number | null;
}
function control(id: ApiId): Control {
  const row = db!
    .prepare('SELECT paused, auto_limit, auto_daily_limit FROM api_controls WHERE api = ?')
    .get(id) as
    { paused: number; auto_limit: number | null; auto_daily_limit: number | null } | undefined;
  const d = def(id);
  const ratio = (n?: number) => (n ? Math.floor(n * AUTO_RATIO) : null);
  return {
    paused: d.pausable !== false && !!row?.paused,
    autoLimit: row?.auto_limit ?? ratio(d.freeMonthly),
    dailyLimit: row?.auto_daily_limit ?? ratio(d.freeDaily),
  };
}

function monthCount(id: ApiId): number {
  return (
    (
      db!
        .prepare('SELECT SUM(count) AS n FROM api_usage WHERE api = ? AND date LIKE ?')
        .get(id, `${month(id)}-%`) as { n: number | null }
    ).n ?? 0
  );
}

function todayCount(id: ApiId): number {
  return (
    (
      db!.prepare('SELECT count FROM api_usage WHERE api = ? AND date = ?').get(id, day(id)) as
        { count: number } | undefined
    )?.count ?? 0
  );
}

/** 어느 상한에 닿았나 (없으면 null) */
function autoStop(id: ApiId, c: Control): 'month' | 'day' | null {
  if (c.autoLimit !== null && monthCount(id) >= c.autoLimit) return 'month';
  if (c.dailyLimit !== null && todayCount(id) >= c.dailyLimit) return 'day';
  return null;
}

/** 지금 불러도 되나: 수동 중지 아님 + 이번 달·오늘 자동 상한 전 */
export function apiAllowed(id: ApiId): boolean {
  if (!db) return true;
  const c = control(id);
  if (c.paused || autoStop(id, c) !== null) return false;
  const pool = def(id).pool;
  return pool ? apiAllowed(pool) : true;
}

/** 부르기 전에: 막혀 있으면 ApiPaused */
export function guardApi(id: ApiId): void {
  if (!apiAllowed(id)) throw new ApiPaused(id);
}

export function trackApi(id: ApiId, n = 1): void {
  if (!db) return;
  db.prepare(
    `INSERT INTO api_usage (api, date, count) VALUES (?, ?, ?)
     ON CONFLICT (api, date) DO UPDATE SET count = count + excluded.count`,
  ).run(id, day(id), n);
  const pool = def(id).pool;
  if (pool) trackApi(pool, n);
}

export function setApiPaused(id: ApiId, paused: boolean): void {
  db!
    .prepare(
      `INSERT INTO api_controls (api, paused) VALUES (?, ?)
       ON CONFLICT (api) DO UPDATE SET paused = excluded.paused`,
    )
    .run(id, paused ? 1 : 0);
}

/** 자동 중지 상한. kind = month(이번 달 호출 수) / day(오늘). null = 기본값(무료 사용량의 95%) */
export function setApiLimit(
  id: ApiId,
  limit: number | null,
  kind: 'month' | 'day' = 'month',
): void {
  const col = kind === 'month' ? 'auto_limit' : 'auto_daily_limit';
  db!
    .prepare(
      `INSERT INTO api_controls (api, ${col}) VALUES (?, ?)
       ON CONFLICT (api) DO UPDATE SET ${col} = excluded.${col}`,
    )
    .run(id, limit);
}

export const isApiId = (v: string): v is ApiId => APIS.some((a) => a.id === v);
export const isPausable = (id: ApiId) => def(id).pausable !== false;
export const isBrowserApi = (v: unknown): v is ApiId =>
  typeof v === 'string' && APIS.some((a) => a.id === v && a.browser);

/** 관리자 화면용: 이번 달 누적·오늘·하루별, 상태 */
export function usageReport() {
  return {
    month: dayIn('Asia/Seoul').slice(0, 7),
    apis: APIS.map((a) => {
      const c = control(a.id);
      const daily = db!
        .prepare('SELECT date, count FROM api_usage WHERE api = ? AND date LIKE ? ORDER BY date')
        .all(a.id, `${month(a.id)}-%`) as { date: string; count: number }[];
      const stop = c.paused ? null : autoStop(a.id, c);
      return {
        id: a.id,
        group: a.group,
        freeMonthly: a.freeMonthly ?? null,
        freeDaily: a.freeDaily ?? null,
        autoLimit: c.autoLimit,
        dailyLimit: c.dailyLimit,
        used: monthCount(a.id),
        today: todayCount(a.id),
        daily,
        paused: c.paused,
        pausable: a.pausable !== false,
        browser: a.browser === true,
        pool: a.pool ?? null,
        poolOnly: a.poolOnly === true,
        retires: a.retires ?? null,
        autoStopped: stop !== null,
        autoStoppedBy: stop,
      };
    }),
  };
}
