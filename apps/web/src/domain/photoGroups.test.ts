import { groupPhotos } from './photoGroups';

const p = (id: string, itemId: string, at: string, tripId = 't') => ({
  id,
  tripId,
  itemId,
  createdAt: at,
});

it('여행 → 일차 → 일정, 가고 싶은 곳·일정 없음은 뒤로, 최근 여행 먼저', () => {
  const items = new Map([
    ['a', { id: 'a', title: '센소지', date: '2026-10-24', startTime: '10:00' }],
    ['b', { id: 'b', title: '스카이트리', date: '2026-10-24', startTime: '15:30' }],
    ['c', { id: 'c', title: '츠키지', date: '2026-10-25' }],
    ['w', { id: 'w', title: '가고 싶은 카페' }],
    ['j', { id: 'j', title: '성산', date: '2026-09-12' }],
  ]);
  const trips = [
    { id: 'j', title: '제주', startDate: '2026-09-12' },
    { id: 't', title: '도쿄', startDate: '2026-10-24' },
  ];
  const days = new Map([['t', ['2026-10-24', '2026-10-25']]]);
  const g = groupPhotos(
    [
      p('4', 'c', '4'),
      p('1', 'b', '1'),
      p('2', 'a', '2'),
      p('3', 'a', '3'),
      p('5', 'gone', '5'),
      p('6', 'w', '6'),
      p('7', 'j', '7', 'j'),
    ],
    trips,
    items,
    days,
  );
  expect(g.map((x) => x.trip.title)).toEqual(['도쿄', '제주']);
  const tokyo = g[0]!;
  expect(tokyo.count).toBe(6);
  expect(tokyo.days.map((d) => d.key)).toEqual([
    { kind: 'day', date: '2026-10-24', n: 1 },
    { kind: 'day', date: '2026-10-25', n: 2 },
    { kind: 'wish' },
    { kind: 'orphan' },
  ]);
  expect(tokyo.days[0]!.items.map((i) => [i.item?.title, i.photos.map((x) => x.id)])).toEqual([
    ['센소지', ['2', '3']],
    ['스카이트리', ['1']],
  ]);
  expect(tokyo.days[3]!.items[0]!.item).toBeNull();
});
