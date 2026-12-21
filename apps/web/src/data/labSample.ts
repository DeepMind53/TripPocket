import {
  addDays,
  essentialKey,
  todayIn,
  uuidv7,
  type ItemKind,
  type LegMode,
  type LocalDate,
} from '@trippocket/shared';
import { bookingRepo } from './repositories/bookingRepo';
import { dayNoteRepo } from './repositories/dayNoteRepo';
import { checklistRepo, type PrepList } from './repositories/checklistRepo';
import { itemRepo } from './repositories/itemRepo';
import { savedPlaceRepo, SavedLimitError } from './repositories/savedPlaceRepo';
import { tripRepo } from './repositories/tripRepo';

/**
 * 실험실 "샘플 테스트"·홈 "샘플 여행으로 둘러보기" (2026-11-03 모든 사용자, 2026-12-21부터 1시간 뒤 자동 삭제). 당장 볼 수 없는 화면을 한 번에 보려고.
 * 2026-12-13 새로 구성 (사용자 요청 "모든 기능이 한 번씩 써지게, 실제 장소로, 비행기·숙소·교통수단 모두, 실험실 것도"):
 * - 🇯🇵 오사카·교토 5일 (오늘 출발 = 여행 중): 인천 출발 날 공항(airportNow)·지연·수하물, 픽업·기차·숙소·식당·입장권·투어,
 *   지금 기준 지난/진행 중/다음 일정, 이동 수단(지하철·버스+지하철·기차·걷기), 모이는 곳, 늦은 밤, Plan B 2개,
 *   근처 가고 싶은 곳, 지운 일정, 하루 한 줄, 체크아웃 날 짐 맡기기(체크아웃 11:00 → 비행기 18:25), 재외공관(오사카)
 * - 🇰🇷 제주 3일 (오늘 출발 = 여행 중): KTX 401(열차 운행 정보) → 목포항 여객선(오늘 운항 상태) → 렌터카,
 *   공식 해수욕장 3곳(기상청 파도·수온, 오늘~3일 뒤), 관광지 방문 집중률(주소의 시군구), 음식점 예약 앱 링크,
 *   제주 → 김포 비행기(공항 버스), 국내 축제·미세먼지
 * - 🇹🇼 타이베이·지우펀 4일 (6일 뒤 = 다가오는 여행): 항공·숙소(조식)·투어·고속철, 준비물·할 일·필수 항목 일부
 *   (준비 현황·D-day·여행지 특보·입국 항목·검역감염병·재외공관)
 * - 🇰🇷 지난 부산 3일 (한 달 전 = 지난 여행): KTX·숙소·비행기, 방문/미방문, 하루 한 줄 (기록 탭·여행 회고)
 * - 나라마다 저장 장소. 실험실 기능은 켜지 않는다 (사용자가 직접). 제목·메모의 [샘플]로 알아보고 지운다.
 *   만든 오사카(여행 중) id를 돌려준다
 */
export const SAMPLE_MARK = '[샘플]';

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => {
  const c = Math.min(Math.max(m, 0), 23 * 60 + 59);
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};
const nowIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(new Date());

type Spot = { title: string; kind: ItemKind; lat: number; lng: number; address: string };
const P = (title: string, kind: ItemKind, lat: number, lng: number, address: string): Spot => ({
  title,
  kind,
  lat,
  lng,
  address,
});

async function makeItem(
  tripId: string,
  date: LocalDate | null,
  s: Spot,
  startTime?: string,
  extra = {},
) {
  return itemRepo.create({
    tripId,
    date,
    kind: s.kind,
    title: s.title,
    ...(startTime ? { startTime } : {}),
    place: {
      name: s.title,
      address: s.address,
      coords: { lat: s.lat, lng: s.lng },
      coordsSource: 'user',
    },
    ...extra,
  });
}

/** 앞 일정에서 오는 이동 수단 (대중교통은 여러 개 — 하루 이동 거리에 수단마다 나눠 더함) */
const leg = (...modes: LegMode[]) => ({ legMode: modes[0]!, legModes: modes });

/** 준비물·할 일 [글, 분류, 체크] 넣기 */
async function addPrep(
  tripId: string,
  list: PrepList,
  rows: readonly (readonly [string, string | undefined, boolean])[],
) {
  for (const [text, category, checked] of rows) {
    const it = await checklistRepo.add(tripId, list, { text, category });
    if (checked) await checklistRepo.setChecked(it.id, true);
  }
}

/** 한 번에 만드는 샘플 여행 수 (오사카·제주·타이베이·부산) — 만든 뒤 알림에 쓴다 */
export const SAMPLE_TRIPS = 4;

export async function createLabSample(): Promise<string> {
  const id = await createJapan();
  await createJeju();
  await createTaiwan();
  await createBusan();
  await createSavedPlaces();
  // 실험실 기능은 켜지 않는다 — 기본은 모두 꺼짐, 사용자가 직접 켠다 (사용자 요청 2026-11-03)
  return id;
}

/** 🇯🇵 오늘 출발 오사카·교토 5일 — 여행 중 화면 전부 */
async function createJapan(): Promise<string> {
  const tz = 'Asia/Tokyo';
  const today = todayIn(tz);
  const day = (n: number) => addDays(today, n);
  const trip = await tripRepo.create({
    sample: true,
    title: `${SAMPLE_MARK} 오사카·교토 5일`,
    destinations: [
      {
        name: '오사카',
        kind: 'city',
        countryCode: 'JP',
        timezone: tz,
        coords: { lat: 34.6937, lng: 135.5023 },
      },
      {
        name: '교토',
        kind: 'city',
        countryCode: 'JP',
        timezone: tz,
        coords: { lat: 35.0116, lng: 135.7681 },
      },
    ],
    startDate: today,
    endDate: day(4),
    timezone: tz,
    cover: { emoji: '🏯', color: '#2F6BFF' },
    memo: `${SAMPLE_MARK} 2일차 교토, 4일차 체크아웃 뒤 짐 맡기고 쇼핑`,
  });

  // 항공: 오늘 인천 출발(출발 날 공항 지금·항공편 지연·수하물), 5일차 귀국
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '대한항공 KE723',
    provider: '대한항공',
    confirmationNo: 'SMPL01',
    start: { date: today, time: '08:30', place: 'ICN' },
    end: { date: today, time: '10:20', place: 'KIX' },
    details: {
      flightNo: 'KE723',
      seat: '32A',
      terminal: 'T2',
      arrivalTerminal: 'T1',
      baggage: '위탁 23kg · 기내 10kg',
      payment: 'paid',
    },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '대한항공 KE724',
    provider: '대한항공',
    confirmationNo: 'SMPL02',
    start: { date: day(4), time: '18:25', place: 'KIX' },
    end: { date: day(4), time: '20:20', place: 'ICN' },
    details: { flightNo: 'KE724', seat: '32A', terminal: 'T1', arrivalTerminal: 'T2' },
  });
  // 공항 픽업 (만나는 곳·인원)
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'transfer',
    title: '간사이 공항 픽업',
    provider: '클룩',
    confirmationNo: 'PICK21',
    start: { date: today, time: '11:00', place: '간사이 공항 T1 도착 로비' },
    details: {
      direction: 'pickup',
      partySize: 2,
      meetingPoint: '1층 도착 로비 북쪽 출구 앞',
      payment: 'paid',
    },
  });
  // 숙소 (조식 날짜·객실·취소 마감·현장 결제) — 마지막 날 11:00 체크아웃 → 18:25 비행기 (짐 맡기기)
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '호텔 한큐 레스파이어 오사카',
    confirmationNo: 'HTL777',
    start: { date: today, time: '15:00', coords: { lat: 34.7036, lng: 135.4955 } },
    end: { date: day(4), time: '11:00' },
    details: {
      address: '오사카 기타구 오후카초 1-1',
      phone: '+81-6-6376-8111',
      roomType: '더블룸 금연',
      breakfast: true,
      breakfastDates: [day(1), day(2)],
      cancelBy: today,
      payment: 'onsite',
    },
    priceNote: '현장 결제 4박',
  });
  // 투어 (만나는 곳)
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'tour',
    title: '아라시야마 반나절 투어',
    provider: 'KKday',
    confirmationNo: 'KK2244',
    start: { date: day(2), time: '08:40', place: '오사카역 미도스지 북쪽 출구' },
    end: { date: day(2), time: '14:00' },
    details: { meetingPoint: '오사카역 미도스지 북쪽 출구 앞', partySize: 2, payment: 'paid' },
  });
  // 입장권 (바우처 링크)
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'ticket',
    title: '유니버설 스튜디오 재팬 1일권',
    confirmationNo: 'USJ3001',
    start: { date: day(3), time: '09:00', place: '유니버설 스튜디오 재팬' },
    details: { voucherUrl: 'https://www.usj.co.jp/web/ko/kr', payment: 'paid' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'restaurant',
    title: '쿠시카츠 다루마 신세카이 본점',
    confirmationNo: 'RSV12',
    start: { date: day(3), time: '19:00', place: '오사카 나니와구 에비스히가시 2-3-9' },
    details: { partySize: 2 },
  });
  // 기차 (역 좌표 → 길찾기): 마지막 날 공항 가는 특급
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'train',
    title: 'JR 특급 하루카',
    confirmationNo: 'HRK44',
    start: {
      date: day(4),
      time: '15:30',
      place: '텐노지역',
      coords: { lat: 34.6466, lng: 135.5133 },
    },
    end: { date: day(4), time: '16:05', place: '간사이 공항역' },
    details: { seat: '5호차 9D' },
  });

  // 오늘: 지금 시각 기준 — 앞의 둘은 끝남(방문 버튼), 하나는 진행 중(강조), 뒤는 다음 일정
  const now = mins(nowIn(tz));
  await makeItem(
    trip.id,
    today,
    P('오사카성 천수각', 'place', 34.6873, 135.5262, '오사카 주오구 오사카조 1-1'),
    hhmm(now - 180),
    { endTime: hhmm(now - 120) },
  );
  await makeItem(
    trip.id,
    today,
    P('구로몬 시장', 'food', 34.6654, 135.5066, '오사카 주오구 닛폰바시 2-4-1'),
    hhmm(now - 100),
    { endTime: hhmm(now - 60), ...leg('subway') },
  );
  await makeItem(
    trip.id,
    today,
    P('도톤보리', 'place', 34.6687, 135.5013, '오사카 주오구 도톤보리 1'),
    hhmm(now - 30),
    { endTime: hhmm(now + 60), ...leg('walk') },
  );
  // 이동 일정 (지하철 구간)
  await itemRepo.create({
    tripId: trip.id,
    date: today,
    kind: 'transport',
    title: '미도스지선 난바 → 우메다',
    startTime: hhmm(now + 62),
    transport: { mode: 'subway', from: '난바', to: '우메다' },
  });
  // 버스+지하철 조합 (하루 이동 거리에 수단마다 나눠 더함)
  await makeItem(
    trip.id,
    today,
    P(
      '우메다 스카이 빌딩 공중정원',
      'activity',
      34.7053,
      135.4896,
      '오사카 기타구 오요도나카 1-1-88',
    ),
    hhmm(now + 90),
    leg('bus', 'subway'),
  );
  // 링크·메모가 있는 일정
  await makeItem(
    trip.id,
    today,
    P('나카자키초 카페 거리', 'cafe', 34.7071, 135.5056, '오사카 기타구 나카자키니시 1'),
    hhmm(now + 180),
    { url: 'https://osaka-info.jp/ko/', memo: `${SAMPLE_MARK} 골목 카페 산책`, ...leg('walk') },
  );
  await itemRepo.create({
    tripId: trip.id,
    date: today,
    kind: 'note',
    title: '메모',
    memo: `${SAMPLE_MARK} 이코카 충전 ¥3,000\n간사이 패스 챙기기`,
  });

  // 2일차 교토: 모이는 곳, 기차·버스·버스+지하철, 늦은 밤 일정
  await makeItem(
    trip.id,
    day(1),
    P('교토역 중앙 출구', 'place', 34.9858, 135.7588, '교토 시모교구 히가시시오코지초'),
    '09:00',
    { meetup: true, ...leg('train') },
  );
  await makeItem(
    trip.id,
    day(1),
    P('후시미 이나리 신사', 'place', 34.9671, 135.7727, '교토 후시미구 후카쿠사야부노우치초 68'),
    '10:00',
    leg('train'),
  );
  await makeItem(
    trip.id,
    day(1),
    P('기요미즈데라', 'place', 34.9949, 135.785, '교토 히가시야마구 기요미즈 1-294'),
    '13:00',
    leg('bus'),
  );
  await makeItem(
    trip.id,
    day(1),
    P('니시키 시장', 'food', 35.005, 135.7649, '교토 나카교구 니시키코지도리'),
    '15:30',
    leg('bus', 'subway'),
  );
  await makeItem(
    trip.id,
    day(1),
    P('폰토초 골목', 'food', 35.005, 135.7708, '교토 나카교구 폰토초'),
    '22:30',
    leg('walk'),
  );
  // 3일차 아라시야마(투어) → 킨카쿠지
  await makeItem(
    trip.id,
    day(2),
    P('아라시야마 치쿠린', 'place', 35.017, 135.6713, '교토 우쿄구 사가오구라야마타부치야마초'),
    '10:00',
  );
  await makeItem(
    trip.id,
    day(2),
    P('덴류지', 'place', 35.0158, 135.6738, '교토 우쿄구 사가텐류지스스키노바바초 68'),
    '11:30',
    leg('walk'),
  );
  await makeItem(
    trip.id,
    day(2),
    P('킨카쿠지', 'place', 35.0394, 135.7292, '교토 기타구 긴카쿠지초 1'),
    '15:00',
    leg('bus'),
  );
  // 4일차 USJ → 신세카이
  await makeItem(
    trip.id,
    day(3),
    P(
      '유니버설 스튜디오 재팬',
      'activity',
      34.6654,
      135.4323,
      '오사카 고노하나구 사쿠라지마 2-1-33',
    ),
    '09:00',
    leg('train'),
  );
  await makeItem(
    trip.id,
    day(3),
    P('신세카이 쓰텐카쿠', 'place', 34.6525, 135.5063, '오사카 나니와구 에비스히가시 1-18-6'),
    '18:00',
    leg('train', 'subway'),
  );
  // 5일차 체크아웃 뒤 쇼핑 → 하루카
  await makeItem(
    trip.id,
    day(4),
    P('신사이바시스지 상점가', 'shopping', 34.6738, 135.5016, '오사카 주오구 신사이바시스지'),
    '12:00',
    leg('subway'),
  );

  // 날짜 없는 가고 싶은 곳 — 도톤보리 근처라 "근처 가고 싶은 곳"에 뜬다
  await makeItem(
    trip.id,
    null,
    P('호젠지 요코초', 'place', 34.6681, 135.5023, '오사카 주오구 난바 1-2-16'),
  );
  await makeItem(
    trip.id,
    null,
    P('돈키호테 도톤보리점', 'shopping', 34.6688, 135.503, '오사카 주오구 소에몬초 7-13'),
  );
  // 지운 일정 하나 (마이 → 삭제 기록 복원에서 되살리기)
  const gone = await makeItem(
    trip.id,
    day(1),
    P('헵파이브 관람차', 'activity', 34.7038, 135.5004, '오사카 기타구 가쿠다초 5-15'),
  );
  await itemRepo.softDelete(gone.id);

  // Plan B: 2일차에 비 오는 날 실내 플랜, 피곤한 날 쉬는 플랜
  const rainy = uuidv7();
  const tired = uuidv7();
  await tripRepo.update(trip.id, {
    dayPlans: [
      {
        id: rainy,
        date: day(1),
        name: 'Plan B 비 오는 날',
        match: 'any',
        conditions: [{ type: 'weather', weather: ['rain', 'snow', 'storm'] }],
      },
      {
        id: tired,
        date: day(1),
        name: 'Plan C 쉬는 날',
        match: 'any',
        conditions: [{ type: 'fatigue', value: 4 }],
      },
    ],
  });
  for (const [i, s] of [
    P('교토 국립박물관', 'place', 34.99, 135.7732, '교토 히가시야마구 차야초 527'),
    P('교토 수족관', 'activity', 34.9875, 135.7468, '교토 시모교구 간키지초 35-1'),
  ].entries())
    await makeItem(trip.id, day(1), s, hhmm(10 * 60 + i * 180), { planId: rainy });
  await makeItem(
    trip.id,
    day(1),
    P(
      '후나오카 온천',
      'activity',
      35.0379,
      135.7429,
      '교토 기타구 무라사키노미나미후나오카초 82-1',
    ),
    '13:00',
    { planId: tired },
  );
  // 하루 한 줄 기록
  await dayNoteRepo.set(trip.id, today, '구로몬 시장 참치 초밥이 오늘의 발견');

  // 준비물·할 일 — 여행 중이라 거의 끝남
  await addPrep(trip.id, 'packing', [
    ['여권', '서류', true],
    ['항공권 e티켓', '서류', true],
    ['충전기·보조배터리', '전자기기', true],
    ['돼지코 어댑터', '전자기기', false],
    ['우산', '기타', false],
  ]);
  await addPrep(trip.id, 'todo', [
    ['이코카 앱 설치', undefined, true],
    ['유심 개통', undefined, true],
    ['USJ 익스프레스 시간 확인', undefined, false],
  ]);
  return trip.id;
}

/** 🇰🇷 오늘 출발 제주 3일 — KTX → 여객선 → 렌터카, 해수욕장·집중률·공항 버스 */
async function createJeju(): Promise<void> {
  const tz = 'Asia/Seoul';
  const today = todayIn(tz);
  const day = (n: number) => addDays(today, n);
  const trip = await tripRepo.create({
    sample: true,
    title: `${SAMPLE_MARK} 제주 3일 (배로 가기)`,
    destinations: [
      {
        name: '제주',
        kind: 'city',
        countryCode: 'KR',
        timezone: tz,
        coords: { lat: 33.4996, lng: 126.5312 },
      },
    ],
    startDate: today,
    endDate: day(2),
    timezone: tz,
    cover: { emoji: '🍊', color: '#F5A524' },
    memo: `${SAMPLE_MARK} 용산에서 KTX, 목포항에서 배, 올 때는 비행기`,
  });
  // 열차 운행 정보: 코레일 열차 이름 + 번호
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'train',
    title: 'KTX 401 용산 → 목포',
    provider: '코레일',
    confirmationNo: 'KTX401',
    start: {
      date: today,
      time: '05:07',
      place: '용산역',
      coords: { lat: 37.5298, lng: 126.9648 },
    },
    end: { date: today, time: '07:39', place: '목포역' },
    details: { seat: '3호차 7A' },
  });
  // 여객선 운항 상태: 배 이름·항구 이름 (예약 종류는 '기타')
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'other',
    title: '퀸메리2 목포 → 제주 여객선',
    provider: '씨월드고속훼리',
    confirmationNo: 'SEA909',
    start: { date: today, time: '09:00', place: '목포항 여객터미널' },
    end: { date: today, time: '13:30', place: '제주항 연안여객터미널' },
    details: { payment: 'paid' },
  });
  // 렌터카 (차종·번호·보험 — 여행 중이라 빠른 메뉴에 크게)
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: '제주 렌터카',
    provider: '롯데렌터카',
    confirmationNo: 'CAR909',
    start: { date: today, time: '14:00', place: '제주항 연안여객터미널' },
    end: { date: day(2), time: '16:00', place: '제주공항 렌터카 하우스' },
    details: { carModel: '아이오닉 5', plate: '12하 3456', insurance: '완전자차' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '함덕 바다 스테이',
    confirmationNo: 'STAY32',
    start: { date: today, time: '16:00', coords: { lat: 33.5411, lng: 126.6626 } },
    end: { date: day(2), time: '11:00' },
    details: { address: '제주 제주시 조천읍 함덕리', payment: 'paid' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'restaurant',
    title: '우진해장국',
    start: { date: day(1), time: '08:00', place: '제주 제주시 서사로 11' },
    details: { partySize: 2 },
  });
  // 공항 버스·출발 날 공항(김포·제주): 제주 → 김포
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '제주항공 7C112',
    provider: '제주항공',
    confirmationNo: 'SMPL05',
    start: { date: day(2), time: '17:30', place: 'CJU' },
    end: { date: day(2), time: '18:40', place: 'GMP' },
    details: { flightNo: '7C112', baggage: '위탁 15kg' },
  });

  // 공식 해수욕장(기상청 표 이름·5km 안) 3곳이 오늘~2일 뒤에 있다
  await makeItem(
    trip.id,
    today,
    P('동문재래시장', 'food', 33.5121, 126.5276, '제주 제주시 관덕로14길 20'),
    '14:30',
    leg('car'),
  );
  await makeItem(
    trip.id,
    today,
    P('함덕서우봉 해수욕장', 'place', 33.5434, 126.6694, '제주 제주시 조천읍 함덕리'),
    '16:30',
    leg('car'),
  );
  // 음식점 예약 앱 링크
  await makeItem(
    trip.id,
    today,
    P('자매국수', 'food', 33.5146, 126.5229, '제주 제주시 탑동로11길 6'),
    '19:00',
    {
      ...leg('car'),
      reserveLinks: {
        naver: 'https://map.naver.com/p/search/%EC%9E%90%EB%A7%A4%EA%B5%AD%EC%88%98',
      },
    },
  );
  await makeItem(
    trip.id,
    day(1),
    P('협재 해수욕장', 'place', 33.3945, 126.24, '제주 제주시 한림읍 협재리'),
    '10:00',
    leg('car'),
  );
  await makeItem(
    trip.id,
    day(1),
    P('한림공원', 'place', 33.3893, 126.2391, '제주 제주시 한림읍 한림로 300'),
    '12:00',
    leg('walk'),
  );
  await makeItem(
    trip.id,
    day(1),
    P('오설록 티뮤지엄', 'cafe', 33.3059, 126.2894, '제주 서귀포시 안덕면 신화역사로 15'),
    '14:30',
    leg('car'),
  );
  await makeItem(
    trip.id,
    day(2),
    P('성산 일출봉', 'place', 33.4581, 126.9425, '제주 서귀포시 성산읍 일출로 284-12'),
    '07:00',
    leg('car'),
  );
  await makeItem(
    trip.id,
    day(2),
    P('이호테우 해수욕장', 'place', 33.498, 126.4527, '제주 제주시 이호일동'),
    '12:00',
    leg('car'),
  );
  await dayNoteRepo.set(trip.id, today, '새벽 KTX에 배까지, 바다 보며 입도');
  await addPrep(trip.id, 'packing', [
    ['신분증 (배 탈 때)', '서류', true],
    ['운전면허증', '서류', true],
    ['멀미약', '기타', false],
    ['선크림', '세면도구', false],
  ]);
}

/** 🇹🇼 6일 뒤 타이베이·지우펀 4일 — 다가오는 여행 (준비 현황·D-day·특보·입국 항목·검역감염병) */
async function createTaiwan(): Promise<void> {
  const tz = 'Asia/Taipei';
  const today = todayIn(tz);
  const day = (n: number) => addDays(today, n);
  const trip = await tripRepo.create({
    sample: true,
    title: `${SAMPLE_MARK} 타이베이·지우펀 4일`,
    destinations: [
      {
        name: '타이베이',
        kind: 'city',
        countryCode: 'TW',
        timezone: tz,
        coords: { lat: 25.033, lng: 121.5654 },
      },
    ],
    startDate: day(6),
    endDate: day(9),
    timezone: tz,
    cover: { emoji: '🧋', color: '#FF6B4A' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '에바항공 BR169',
    provider: '에바항공',
    confirmationNo: 'SMPL03',
    start: { date: day(6), time: '09:00', place: 'ICN' },
    end: { date: day(6), time: '10:40', place: 'TPE' },
    details: { flightNo: 'BR169', terminal: 'T1', arrivalTerminal: 'T2', baggage: '위탁 23kg' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '에바항공 BR170',
    provider: '에바항공',
    confirmationNo: 'SMPL04',
    start: { date: day(9), time: '11:50', place: 'TPE' },
    end: { date: day(9), time: '15:20', place: 'ICN' },
    details: { flightNo: 'BR170' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '시티즌M 타이베이 북역',
    confirmationNo: 'CZM58',
    start: { date: day(6), time: '15:00', coords: { lat: 25.0486, lng: 121.5114 } },
    end: { date: day(9), time: '11:00' },
    details: {
      address: '타이베이 다퉁구 청더로 1단 3',
      breakfast: true,
      cancelBy: day(3),
      payment: 'paid',
    },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'tour',
    title: '예스진지 버스 투어',
    provider: 'KKday',
    confirmationNo: 'KK7788',
    start: { date: day(7), time: '08:30', place: '타이베이역 M4 출구' },
    end: { date: day(7), time: '19:00' },
    details: { meetingPoint: '타이베이역 M4 출구 앞', partySize: 2, payment: 'paid' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'train',
    title: '대만 고속철 타이베이 → 타이중',
    confirmationNo: 'THSR21',
    start: { date: day(8), time: '09:16', place: '타이베이역' },
    end: { date: day(8), time: '10:05', place: '타이중역' },
    details: { seat: '7호차 12A' },
  });
  const spots: [number, string, Spot, LegMode[]][] = [
    [6, '13:00', P('타이베이 101', 'place', 25.0339, 121.5645, '타이베이 신이구 신이로 5단 7'), []],
    [
      6,
      '18:00',
      P('딘타이펑 신이점', 'food', 25.0331, 121.5654, '타이베이 신이구 숭가오로 194'),
      ['walk'],
    ],
    [
      6,
      '20:30',
      P('라오허제 야시장', 'food', 25.0509, 121.5776, '타이베이 쑹산구 라오허제'),
      ['subway', 'bus'],
    ],
    [7, '16:00', P('지우펀 옛거리', 'place', 25.1092, 121.8448, '신베이 루이팡구 지산제'), []],
    [8, '13:00', P('무지개 마을', 'place', 24.1338, 120.6098, '타이중 난툰구 춘안로 56'), ['bus']],
    [8, '19:00', P('펑자 야시장', 'food', 24.1749, 120.6459, '타이중 시툰구 원화로'), ['bus']],
  ];
  for (const [n, time, s, modes] of spots)
    await makeItem(trip.id, day(n), s, time, modes.length ? leg(...modes) : {});
  await addPrep(trip.id, 'packing', [
    ['여권', '서류', true],
    ['이지카드', '서류', false],
    ['110V 어댑터', '전자기기', false],
    ['우비', '의류', false],
  ]);
  await addPrep(trip.id, 'todo', [
    ['대만 입국신고서 온라인 작성', undefined, false],
    ['환전 (대만 달러)', undefined, true],
  ]);
  // 필수 항목 일부 체크 (준비 화면 "필수 항목 체크리스트 n/N")
  await checklistRepo.setEssential(trip.id, essentialKey('ALL', 'insurance'), true);
  await checklistRepo.setEssential(trip.id, essentialKey('ALL', 'data'), true);
}

/** 🇰🇷 한 달 전 부산 3일 — 지난 여행 (기록 탭·방문 기록·여행 회고) */
async function createBusan(): Promise<void> {
  const tz = 'Asia/Seoul';
  const s0 = addDays(todayIn(tz), -32);
  const day = (n: number) => addDays(s0, n);
  const trip = await tripRepo.create({
    sample: true,
    title: `${SAMPLE_MARK} 지난 부산 3일`,
    destinations: [
      {
        name: '부산',
        kind: 'city',
        countryCode: 'KR',
        timezone: tz,
        coords: { lat: 35.1796, lng: 129.0756 },
      },
    ],
    startDate: s0,
    endDate: day(2),
    timezone: tz,
    cover: { emoji: '🌊', color: '#0EA5E9' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'train',
    title: 'KTX 101 서울 → 부산',
    provider: '코레일',
    confirmationNo: 'KTX101',
    start: { date: s0, time: '05:13', place: '서울역', coords: { lat: 37.5547, lng: 126.9707 } },
    end: { date: s0, time: '07:52', place: '부산역' },
    details: { seat: '8호차 3D' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '해운대 오션 스테이',
    confirmationNo: 'STAY51',
    start: { date: s0, time: '15:00', coords: { lat: 35.1595, lng: 129.1604 } },
    end: { date: day(2), time: '11:00' },
    details: { address: '부산 해운대구 해운대해변로 264', payment: 'paid' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '에어부산 BX8815',
    provider: '에어부산',
    confirmationNo: 'SMPL06',
    start: { date: day(2), time: '19:00', place: 'PUS' },
    end: { date: day(2), time: '20:00', place: 'GMP' },
    details: { flightNo: 'BX8815' },
  });
  const busan: [number, string, Spot, 'visited' | 'skipped'][] = [
    [
      0,
      '09:00',
      P('자갈치시장', 'food', 35.0966, 129.0306, '부산 중구 자갈치해안로 52'),
      'visited',
    ],
    [
      0,
      '11:00',
      P('감천문화마을', 'place', 35.0975, 129.0106, '부산 사하구 감내2로 203'),
      'visited',
    ],
    [0, '16:00', P('해운대 해수욕장', 'place', 35.1589, 129.1617, '부산 해운대구 우동'), 'visited'],
    [
      1,
      '10:00',
      P('흰여울문화마을', 'place', 35.0786, 129.0446, '부산 영도구 영선동4가'),
      'visited',
    ],
    [1, '13:00', P('태종대', 'place', 35.0532, 129.0873, '부산 영도구 전망로 24'), 'skipped'],
    [
      1,
      '20:00',
      P('광안리 해수욕장', 'place', 35.1536, 129.1194, '부산 수영구 광안2동'),
      'visited',
    ],
    [
      2,
      '11:00',
      P('해동 용궁사', 'place', 35.1883, 129.2233, '부산 기장군 기장읍 용궁길 86'),
      'visited',
    ],
  ];
  for (const [n, time, s, visit] of busan) {
    const it = await makeItem(trip.id, day(n), s, time);
    await itemRepo.setVisit(it.id, visit);
  }
  for (const [date, text] of [
    [s0, '자갈치 회 한 접시로 시작'],
    [day(1), '광안대교 야경은 사진보다 크다'],
    [day(2), '용궁사 바닷바람이 시원했다'],
  ] as const)
    await dayNoteRepo.set(trip.id, date, text);
  await addPrep(trip.id, 'packing', [
    ['신분증', '서류', true],
    ['보조배터리', '전자기기', true],
  ]);
}

/** 저장한 장소 (저장 탭 나라 칸·일정 추가 고르기) — 나라마다 */
async function createSavedPlaces(): Promise<void> {
  const saved = [
    { name: '551 호라이 난바 본점', kind: 'food', countryCode: 'JP', cityTag: '오사카' },
    { name: '나카노시마 공원', kind: 'place', countryCode: 'JP', cityTag: '오사카' },
    { name: '은각사', kind: 'place', countryCode: 'JP', cityTag: '교토' },
    { name: '딘타이펑 신이점', kind: 'food', countryCode: 'TW', cityTag: '타이베이' },
    { name: '융캉제', kind: 'place', countryCode: 'TW', cityTag: '타이베이' },
    { name: '오설록 티뮤지엄', kind: 'cafe', countryCode: 'KR', cityTag: '제주' },
    { name: '우진해장국', kind: 'food', countryCode: 'KR', cityTag: '제주' },
    { name: '해운대 시장', kind: 'food', countryCode: 'KR', cityTag: '부산' },
  ] as const;
  for (const s of saved) {
    try {
      await savedPlaceRepo.create({ ...s, memo: SAMPLE_MARK, sample: true });
    } catch (e) {
      if (!(e instanceof SavedLimitError)) throw e;
    }
  }
}

/** 샘플은 만든 지 1시간이 지나면 지운다 (사용자 요청 2026-11-03 24시간 → 2026-12-21 1시간) */
export const SAMPLE_TTL_MS = 3_600_000;

/**
 * 앱이 샘플로 만든 여행·저장 장소 지우기 (expiredOnly = 1시간 지난 것만). 지운 여행 수.
 * 사용자가 만든 여행은 제목에 [샘플]을 써도 지우지 않게 sample 표시로만 고른다 (2026-12-21)
 */
export async function removeLabSample(opts: { expiredOnly?: boolean } = {}): Promise<number> {
  const cutoff = Date.now() - SAMPLE_TTL_MS;
  const due = (x: { createdAt: string }) => !opts.expiredOnly || Date.parse(x.createdAt) < cutoff;
  const trips = (await tripRepo.listActive()).filter((t) => t.sample === true && due(t));
  for (const t of trips) {
    // 안의 일정·예약·준비 목록까지 (여행만 지우면 방문 기록 등이 남는다)
    for (const i of await itemRepo.listByTrip(t.id)) await itemRepo.softDelete(i.id);
    for (const b of await bookingRepo.listByTrip(t.id)) await bookingRepo.softDelete(b.id);
    for (const list of ['packing', 'todo', 'essentials'] as const)
      for (const c of await checklistRepo.list(t.id, list)) await checklistRepo.softDelete(c.id);
    // 하루 한 줄 기록도 (빈 글로 바꾸면 삭제 표시)
    for (const n of await dayNoteRepo.listByTrip(t.id)) await dayNoteRepo.set(t.id, n.date, '');
    await tripRepo.softDelete(t.id);
  }
  for (const p of await savedPlaceRepo.listActive())
    if (p.sample === true && due(p)) await savedPlaceRepo.softDelete(p.id);
  return trips.length;
}
