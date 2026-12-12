import type { Booking, ItineraryItem, TrainRun } from '@trippocket/shared';
import {
  bookingTransport,
  itemTransport,
  korailTrainNo,
  shouldAsk,
  trainView,
} from './transportStatus';

const booking = (o: Partial<Booking>) =>
  ({
    id: 'b',
    tripId: 't',
    kind: 'train',
    title: 'KTX 101',
    start: { date: '2026-12-12', time: '08:15', place: '서울역' },
    end: { date: '2026-12-12', time: '11:25', place: '부산' },
    ...o,
  }) as Booking;

const item = (o: Partial<ItineraryItem>) =>
  ({
    id: 'i',
    tripId: 't',
    kind: 'transport',
    title: '',
    date: '2026-12-12',
    order: 'a',
    ...o,
  }) as ItineraryItem;

describe('열차 번호', () => {
  it('코레일 열차 이름 + 번호만', () => {
    expect(korailTrainNo('KTX 101')).toBe('101');
    expect(korailTrainNo('KTX-산천 105호')).toBe('105');
    expect(korailTrainNo('ITX-새마을 1081')).toBe('1081');
    expect(korailTrainNo('무궁화호 1203')).toBe('1203');
    expect(korailTrainNo('ktx 00023')).toBe('23');
    expect(korailTrainNo('SRT 301')).toBeUndefined();
    expect(korailTrainNo('신칸센 노조미 21')).toBeUndefined();
    expect(korailTrainNo('KTX 타기')).toBeUndefined();
  });
});

describe('물어볼 대상', () => {
  it('기차 예약: 번호·날짜·탈 역·내릴 역', () => {
    expect(bookingTransport(booking({}))).toEqual({
      kind: 'train',
      no: '101',
      date: '2026-12-12',
      from: '서울역',
      to: '부산',
    });
  });
  it('해외(한국 시간대가 아닌) 예약·항공·숙소는 없음', () => {
    expect(
      bookingTransport(booking({ start: { date: '2026-12-12', timezone: 'Asia/Tokyo' } })),
    ).toBeNull();
    expect(bookingTransport(booking({ kind: 'flight', title: '여객선 아님' }))).toBeNull();
  });
  it('배 예약·일정: 제목·출발지·도착지 글과 시각', () => {
    expect(
      bookingTransport(
        booking({
          kind: 'ticket',
          title: '울릉도 여객선',
          start: { date: '2026-12-12', time: '08:30', place: '포항' },
          end: undefined,
        }),
      ),
    ).toEqual({ kind: 'ferry', date: '2026-12-12', text: '울릉도 여객선 포항', time: '08:30' });
    expect(bookingTransport(booking({ kind: 'tour', title: '시내 투어' }))).toBeNull();
    expect(
      itemTransport(
        item({
          title: '우도 가기',
          startTime: '10:00',
          transport: { mode: 'ferry', from: '성산' },
        }),
        undefined,
        'Asia/Seoul',
      ),
    ).toEqual({ kind: 'ferry', date: '2026-12-12', text: '우도 가기 성산', time: '10:00' });
  });
  it('일정: 연결한 예약이 먼저, 없으면 일정 제목의 열차 번호', () => {
    expect(itemTransport(item({ title: '점심' }), booking({}), 'Asia/Seoul')?.kind).toBe('train');
    expect(
      itemTransport(
        item({ title: 'KTX 23', transport: { mode: 'train', from: '용산', to: '목포' } }),
        undefined,
        'Asia/Seoul',
      ),
    ).toEqual({ kind: 'train', no: '23', date: '2026-12-12', from: '용산', to: '목포' });
    expect(itemTransport(item({ title: 'KTX 23' }), undefined, 'Europe/Paris')).toBeNull();
    expect(
      itemTransport(item({ kind: 'food', title: '횟집' }), undefined, 'Asia/Seoul'),
    ).toBeNull();
  });
  it('여객선은 오늘만, 열차는 이틀 전 ~ 30일 뒤', () => {
    const ferry = { kind: 'ferry', date: '2026-12-12', text: '여객선' } as const;
    expect(shouldAsk(ferry, '2026-12-12')).toBe(true);
    expect(shouldAsk(ferry, '2026-12-11')).toBe(false);
    const train = (date: string) => ({ kind: 'train', no: '1', date }) as const;
    expect(shouldAsk(train('2026-12-10'), '2026-12-12')).toBe(true);
    expect(shouldAsk(train('2026-12-09'), '2026-12-12')).toBe(false);
    expect(shouldAsk(train('2027-01-11'), '2026-12-12')).toBe(true);
    expect(shouldAsk(train('2027-01-12'), '2026-12-12')).toBe(false);
  });
});

describe('열차 한 줄', () => {
  const run: TrainRun = {
    trainNo: '101',
    plan: { from: '행신', to: '부산', dep: '07:46', arr: '11:16' },
    stops: [
      { station: '행신', dep: '07:46' },
      { station: '서울', arr: '08:09', dep: '08:15' },
      { station: '부산', arr: '11:25' },
    ],
  };
  it('운행 기록: 탈 역 출발·내릴 역 도착, 계획은 출발역·종착역만', () => {
    expect(trainView(run, '서울역', '부산')).toEqual({
      actual: true,
      dep: { station: '서울', time: '08:15', plan: undefined },
      arr: { station: '부산', time: '11:25', plan: '11:16' },
    });
    expect(trainView(run, undefined, undefined)?.dep).toEqual({
      station: '행신',
      time: '07:46',
      plan: '07:46',
    });
  });
  it('기록이 없으면 계획만, 둘 다 없으면 없음', () => {
    expect(trainView({ ...run, stops: [] }, '서울', '부산')).toEqual({
      actual: false,
      dep: { station: '행신', time: '07:46' },
      arr: { station: '부산', time: '11:16' },
    });
    expect(trainView({ trainNo: '1', stops: [] }, undefined, undefined)).toBeNull();
  });
});
