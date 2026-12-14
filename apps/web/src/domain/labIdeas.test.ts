import { firstTripSteps, matchesQuery, suggestLegMode } from './labIdeas';

describe('2026-12-11 실험실 계산', () => {
  it('이동 수단 추천: 가까우면 도보, 멀면 지하철·기차', () => {
    expect(suggestLegMode(0.8)).toBe('walk');
    expect(suggestLegMode(6)).toBe('subway');
    expect(suggestLegMode(80)).toBe('train');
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

  it('도움말 검색: 띄어쓰기 무시, 낱말이 모두 있어야', () => {
    expect(matchesQuery('실수로 지웠어요', '지웠')).toBe(true);
    expect(matchesQuery('여권 만료일·보험', '여권 보험')).toBe(true);
    expect(matchesQuery('여권 만료일', '여권 환율')).toBe(false);
    expect(matchesQuery('아무거나', '  ')).toBe(true);
  });
});
