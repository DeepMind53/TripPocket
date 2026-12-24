import { create } from 'zustand';
import { countUse } from '../shared/lib/usageCount';

/**
 * 실험실 (마이 → 실험실): 정식으로 넣기 전에 시험해 보는 기능의 켜기/끄기.
 * 이 기기에만 저장 (동기화·백업 대상 아님). 새 실험은 LABS에 id를 더하고 i18n `labs.item.<id>`를 쓴다.
 * 정식 기능이 되면 LABS에서 빼고 useLab 호출을 지운다 (docs/code-map.md §3)
 */
export const LABS = [
  // 2026-12-24 5차 (사용자 요청 "에이전트 3개 조사 → 10개 이상 실험실에"): 일정 입력·준비물·날씨·예약·사진·검색
  'timeInsert', // 시각 맞춰 끼워 넣기 — itinerary/ItemFormSheet, domain/formTimes
  'addAnother', // 계속 추가 — ItemFormSheet [저장하고 하나 더]
  'stayChips', // 머무는 시간 칩 — ItemFormSheet
  'editUndo', // 고친 내용 되돌리기 — ItemFormSheet
  'longUndo', // 되돌리기 넉넉히 — shared/ui/toastStore·Toaster (app/LabUndoTime)
  'checkedSink', // 챙긴 것 아래로 — checklist/ChecklistBoard
  'nightQty', // 박 수 맞춤 수량 — checklist/ChecklistPage, domain/nightQty
  'checkoutList', // 숙소 떠나기 전 확인 — itinerary/CheckoutChecks
  'outfitTip', // 오늘 옷차림 — itinerary/DayWeatherLines, domain/outfit
  'forecastShift', // 예보 바뀐 날 — itinerary/DayWeatherLines, domain/forecastShift
  'tempBar', // 기온 범위 막대 — weather/TempRangeBar, domain/tempBar
  'pastStamp', // 지난 예약 도장 — bookings/BookingsPage·BookingCard, domain/bookingDone
  'photoTime', // 사진 찍은 시각으로 — photos/usePhotoAttach, domain/photoTime
  'searchOpen', // 검색 결과 바로 열기 — trips/TripSearchSheet
  // 2026-12-24 4차 정식 (사용자 요청 "1,2,4,5,6,7,8,9,10,11,13,14 기본 적용, 나머지는 설정"): 늘 켜짐 = 체크 바로 저장·
  // 상세 이전·다음·비행 기록·환승 시간 점검·높은 곳 주의·실행 취소 넓히기·다른 날과 바꾸기·지난 여행 준비물·
  // 여러 개 골라 옮기기·해 드는 창가·가기 좋은 달·여행 경로 다시 보기. 설정 "일정" = 면세·검역 주의(준비)·
  // 별 보기 좋은 밤(현지 정보). 켜 둔 기기는 migrateGraduatedLabs가 설정으로 옮긴다
  // 2026-12-17 정식(사용자 요청 "추천 정확도 높이기 기본 적용", 늘 켜짐): AI 추천 정확도 높이기 (docs/14 §6.1)
  // 2026-12-15 정식(사용자 요청 "2,3,4,5,7,8,9,10 기본 적용", 늘 켜짐): 환율 목표 알림·여행 카드 표지·환율 2주 흐름·
  // 더 한산한 날·온라인 체크인 열림·빠른 시각·초성 검색·도시 소개. 보류: 준비물 담당·컨셉 준비물
  // 2026-12-14 (사용자 요청 "아이디어 10개 모두 실험실에", 계산 domain/labWorld.ts · 서버 routes/labInfo.ts)
  // 2026-12-14 1~7번 정식(늘 켜짐): 일본 더위 지수·홍콩 신호·미국 공항 지연·공항 주차·꽃가루·국립공원 알림·홍콩 버스.
  // 짐 무게 어림은 뺐다 (사용자 결정, 저장 칸 weightG는 옛 백업용으로 남김)
  // 2026-12-22 정식 (사용자 요청 "남은 2개 적용, 설정으로 켜고 끄기"): 준비물 담당·컨셉 맞춤 준비물 → 설정 "여행 준비"
  // 2026-12-15 근처 관광공사 추천·근처 위키 명소는 설정 "근처 추천"(nearbyWish)으로 합침 (사용자 요청)
  // 2026-12-14 2차 (사용자 요청 "API 활용·기존 기능 개선·사용성"): 근처 관광공사 추천·근처 위키 명소·환율 2주 흐름·
  // 더 한산한 날·컨셉 맞춤 준비물·온라인 체크인 열림·빠른 시각 고르기·초성으로 찾기
  // 2026-12-15 3차 (사용자 요청 "에이전트 토의로 아이디어"): 먼 날 비 확률·쉬는 날 확인·도착 첫 한 시간·
  // 이동 예약 확인·여권 잃었을 때·1년 중 지금 환율·시차 적응
  // 2026-12-15 3차 정식 (사용자 요청): 먼 날 비 확률·쉬는 날 확인·여권 잃었을 때·1년 중 지금 환율은 늘 켜짐,
  // 시차 적응은 설정 "준비". 뺐다(사용자 결정): 도착 첫 한 시간·이동 예약 확인
  // 2026-12-14 정식(사용자 요청 "7~16번 적용"): 해변 파도·열차 운행·여객선 운항·검역감염병·날씨 배경은 늘 켜짐,
  // 출발 날 공항·재외공관 연락처·관광지 방문 집중률·공항 버스·도시 축제·행사는 설정 "일정". 켜 둔 기기는 migrateGraduatedLabs
  // 2026-12-12 정식(사용자 요청 "3,4,8,9,10,11,13", 설정 "일정"): 예약 글 붙여 넣기·새로 바뀐 일정 표시·이동 수단 추천·
  // 위치 없을 때 바로 고치기·도움말 검색·첫 여행 시작 안내·영업시간 OSM. 켜 둔 기기는 migrateGraduatedLabs가 옮긴다
  // 2026-12-14 이동 수단 한 번에(dayLegMode)는 설정 "일정"으로. 뺐다(사용자 결정): 공유로 장소 저장·앱 아이콘 바로가기·
  // 새 일정 시각 제안·하루 이동 시간 합계·최근 장소·여행 그림(사진으로 그린 그림 포함)
  // 2026-12-10 뺐다(사용자 결정): 남은 일정 미루기·캘린더로 내보내기·단위 바꾸기·타이머
  // 2026-12-05 정식(사용자 요청 "2,3,6,7 빼고 모두 적용", 설정 "일정"): 여러 일정 붙여 넣기·지도 링크로 장소·나눠 내기·
  // 나갈 시각 알림·오늘 일정 보내기·모이는 곳·여행 아이콘·음식점 예약 앱·예약 시각 맞추기·하루 이동 거리·짐 맡기기·
  // 도착역→숙소·비 오는 시간·오프라인 준비·여권 만료·동기화 상태·회고 카드·저장 장소 넣기·준비물 마지막 확인·택시·
  // 여행 복제·날짜 미정 여행. 켜 둔 기기는 settingsStore.migrateGraduatedLabs가 설정으로 옮긴다
  // 2026-11-24 정식(사용자 요청, 늘 켜짐): 사진으로 예약 정보 자동 채우기 — features/bookings/BookingScanButton
  // 2026-11-13 2차 정식(사용자 요청): 오늘의 한마디·걷기 좋은 시간·해 지기까지·더 짧은 순서는 설정 "일정"으로 (켜 둔 기기는 migrateGraduatedLabs).
  // 뺐다(사용자 결정): 숙소 알려 주기·멀리 떨어진 장소·다시 찾은 도시·서울과 기온 비교·한국 연휴 겹침·몇 년 전 오늘·예약 날짜 점검
  // 2026-11-13 정식(사용자 요청, 늘 켜짐): 회화 소리로 듣기(phrases/SpeakButton)·숙소 방향(빠른 메뉴 LodgingCompass).
  // 뺐다(사용자 결정): 금액 크게 보여 주기·일정 사이 빈 시간·여행기 글로 복사
  // 2026-11-13 정식(사용자 요청 "실험실 모두 적용"): 해 질 녘 자동 다크·하루 한 줄 기록·다음 역 카드 노선 색은 설정 "일정"으로,
  // 여권 도장 이미지·여행 요약 카드·사진으로 번역(번역·회화 "메뉴판·안내문 번역")·사진 속 장소·사진 분류는 늘 켜짐.
  // 켜 두었던 기기는 settingsStore.migrateGraduatedLabs가 설정으로 옮긴다
  // 2026-11-11 정식(설정 없이 늘 켜짐, 사용자 요청): 사진·영수증 (ADR-0012)
  // 2026-11-10 정식(설정 "일정", 사용자 요청): 오프라인 준비·외교부 안전공지·축제와 행사·항공편 지연·여행 모드(tripMode).
  // 숙소 최저가는 설정 없이 늘 켜짐. 켜 두었던 기기는 settingsStore.migrateGraduatedLabs가 설정으로 옮긴다
  // 2026-11-09 숙소 최저가 (docs/28, ADR-0010) · 2026-11-03 여행 모드 (docs/25) · 무료 API 2·3단계 (docs/26)
  // 2026-11-03 정식(설정 "일정", 사용자 요청): 대중교통 안내·근처 찾기·공항 → 숙소·숙소 없는 밤·장소 맞춤 팁·
  // 미세먼지 안내·여행지 소개·Plan B. 오프라인 준비만 실험실에 남김.
  // 2026-11-03 뺐다(사용자 결정): 좌측 통행·수돗물·필요한 연차·처음 가는 나라·무료 취소 마감·현장 결제·이른 출발.
  // 2026-10-28 정식: 현지 공휴일 표시·늦은 귀가 안내(설정 "일정"). 뺐다(사용자 결정): 공항 도착 권장 시각·시간 겹침 경고·
  // 골든아워·콘센트·전압·여행 진행률·메모 체크박스·오늘 환율 한 줄·체크인 전 짐 보관.
  // 2026-10-28 정식: 날씨 주의(예전 '비 오는 날 야외 일정')·시차 안내(설정 "일정").
  // 2026-10-28 뺐다(사용자 결정): 한국 시각 같이 보기·체크인 안내·귀국 전날 안내·하루 걷는 거리·비행 중 남은 시간·
  // 오늘 요약·빈 날에 가고 싶은 곳·팁 계산기·항공권 크게 보기.
  // 2026-10-27 정식으로: 근처 가고 싶은 곳·오늘 체크아웃·하루 돌아보기·지금 일정으로 이동(설정 "일정"),
  // 2026-10-27 정식으로: 다음 장소까지 거리·촘촘히 보기(설정 "일정"), 빠듯한 하루는 뺐다(사용자 요청), 메모 속 외화 → 원화, 숙소까지 거리,
  // 하루 일정 글로 복사·날씨 맞춤 준비물·하루 동선 지도·오늘 일정 진행률·일출·일몰(설정),
  // 방문 기록·긴급 연락처·여행 안 검색·하루 일정 복제·인쇄용 일정표·여행 회고.
  // 출발 시각·빠듯한 일정은 일정 화면 위 "다음 일정" 줄로 합쳐 정식. 화면 켜짐 유지는 뺐다 (사용자 요청)
  // 2026-11-03 정식(빠른 메뉴 "현지 정보"): 교통카드·결제 팁·바우처 모아보기 (사용자 요청)
] as const;
export type LabId = (typeof LABS)[number];

/** 처음부터 켜진 실험 (사용자가 끄면 false로 저장) */
export const LABS_ON_BY_DEFAULT: readonly LabId[] = [];

const KEY = 'tp-labs';
/** 한 번 모두 끄기 (사용자 요청 2026-11-03: 샘플 테스트가 전부 켠 것을 모든 기기에서 되돌림) — 값을 바꾸면 다시 한 번 */
const RESET_KEY = 'tp-labs-reset';
const RESET_VERSION = '2026-11-03';

function load(): Partial<Record<LabId, boolean>> {
  try {
    if (localStorage.getItem(RESET_KEY) !== RESET_VERSION) {
      localStorage.removeItem(KEY);
      localStorage.setItem(RESET_KEY, RESET_VERSION);
      return {};
    }
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    // 기본으로 켜진 실험은 끈 값(false)도 기억한다
    return Object.fromEntries(
      LABS.filter(
        (id) => v[id] === true || (v[id] === false && LABS_ON_BY_DEFAULT.includes(id)),
      ).map((id) => [id, v[id] as boolean]),
    );
  } catch {
    return {};
  }
}

export const useLabs = create<Partial<Record<LabId, boolean>>>(load);

export const useLab = (id: LabId): boolean =>
  useLabs((s) => s[id] ?? LABS_ON_BY_DEFAULT.includes(id));

export function setLab(id: LabId, on: boolean, opts: { silent?: boolean } = {}): void {
  useLabs.setState({ [id]: on });
  // 사용자가 직접 켜고 끈 것만 사용 통계로 (샘플이 켠 것은 빼기, 2026-11-02)
  if (!opts.silent) countUse(`lab.${id}.${on ? 'on' : 'off'}`);
  try {
    localStorage.setItem(KEY, JSON.stringify(useLabs.getState()));
  } catch {
    // 저장 못 해도 이번 실행에서는 적용
  }
}
