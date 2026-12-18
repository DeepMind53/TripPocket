import { expect, it } from 'vitest';
import { spreadWish } from './wishSpread';

const at = (id: string, lat: number, date: string | null = null, kind = 'place' as const) => ({
  id,
  date,
  title: id,
  kind,
  place: { name: id, coords: { lat, lng: 127 } },
});

it('가고 싶은 곳마다 가장 가까운 장소가 있는 날로, 위치 없는 곳은 건너뜀 (2026-12-17)', () => {
  const days = new Map([
    ['2027-05-07', [at('공항', 33.5, '2027-05-07')]],
    ['2027-05-08', [at('성산', 33.46, '2027-05-08'), at('우도', 33.5, '2027-05-08')]],
    ['2027-05-09', [{ id: 'm', date: '2027-05-09', title: '메모', kind: 'note' as const }]],
  ]);
  const { moves, skipped } = spreadWish(
    [at('섭지코지', 33.43), { id: 'x', date: null, title: '어딘가', kind: 'place' as const }],
    days,
  );
  expect(moves).toEqual([
    expect.objectContaining({ id: '섭지코지', date: '2027-05-08', near: '성산' }),
  ]);
  expect(skipped).toEqual(['x']);
});
