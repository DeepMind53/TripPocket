import {
  addMinutes,
  firstTripSteps,
  matchesQuery,
  parseShared,
  recentPlaces,
  suggestLegMode,
  travelPadMin,
} from './labIdeas';

describe('2026-12-11 실험실 계산', () => {
  it('이동 수단 추천: 가까우면 도보, 멀면 지하철·기차', () => {
    expect(suggestLegMode(0.8)).toBe('walk');
    expect(suggestLegMode(6)).toBe('subway');
    expect(suggestLegMode(80)).toBe('train');
  });

  it('이동 시간 어림: 2km까지 걷기, 그 뒤 대중교통 어림, 5분 단위·3시간까지', () => {
    expect(travelPadMin(0)).toBe(0);
    expect(travelPadMin(1) % 5).toBe(0);
    expect(travelPadMin(10)).toBe(35);
    expect(travelPadMin(500)).toBe(180);
  });

  it('시각 더하기: 자정을 넘으면 빈 값', () => {
    expect(addMinutes('10:40', 35)).toBe('11:15');
    expect(addMinutes('23:50', 15)).toBe('');
  });

  it('첫 여행 안내: 지운 예약·예약에서 온 일정·메모는 세지 않는다', () => {
    expect(
      firstTripSteps(
        [{ kind: 'flight' }, { kind: 'lodging', deletedAt: '2026-12-01T00:00:00Z' }],
        [{ kind: 'transport', bookingId: 'b' }, { kind: 'note' }],
      ),
    ).toEqual({ flight: true, lodging: false, plan: false });
    expect(firstTripSteps([], [{ kind: 'place' }]).plan).toBe(true);
  });

  it('공유받은 글: 제목·첫 줄을 이름으로, 지도 링크면 좌표', () => {
    expect(
      parseShared({ text: '이치란 라멘\nhttps://maps.google.com/?q=35.7148,139.7967' }),
    ).toEqual({
      name: '이치란 라멘',
      coords: { lat: 35.7148, lng: 139.7967 },
      link: 'https://maps.google.com/?q=35.7148,139.7967',
    });
    expect(parseShared({ title: '센소지', url: 'https://maps.app.goo.gl/abc' })).toEqual({
      name: '센소지',
      link: 'https://maps.app.goo.gl/abc',
    });
  });

  it('최근 장소: 같은 나라 다른 여행, 이 여행에 있는 이름·예약·좌표 없는 것은 빼고 최근 순', () => {
    const at = { lat: 35, lng: 139 };
    const items = [
      { tripId: 'old', title: '센소지', updatedAt: '2026-01-02', place: { coords: at } },
      { tripId: 'old', title: '이치란', updatedAt: '2026-01-03', place: { coords: at } },
      {
        tripId: 'old',
        title: '호텔',
        updatedAt: '2026-01-04',
        bookingId: 'b',
        place: { coords: at },
      },
      { tripId: 'old', title: '메모', updatedAt: '2026-01-05' },
      { tripId: 'paris', title: '루브르', updatedAt: '2026-01-06', place: { coords: at } },
      { tripId: 'now', title: '센소지', updatedAt: '2026-01-01', place: { coords: at } },
    ];
    expect(recentPlaces(items, 'now', new Set(['old'])).map((i) => i.title)).toEqual(['이치란']);
  });

  it('도움말 검색: 띄어쓰기 무시, 낱말이 모두 있어야', () => {
    expect(matchesQuery('실수로 지웠어요', '지웠')).toBe(true);
    expect(matchesQuery('여권 만료일·보험', '여권 보험')).toBe(true);
    expect(matchesQuery('여권 만료일', '여권 환율')).toBe(false);
    expect(matchesQuery('아무거나', '  ')).toBe(true);
  });
});
