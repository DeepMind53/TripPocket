import { compareKeys, keysBetween } from '@trippocket/shared';
import { orderChanges } from './orderKeys';

const [a, b, c, d] = keysBetween(null, null, 4) as [string, string, string, string];
const apply = (rows: { id: string; order: string | null }[]) => {
  const ch = orderChanges(rows);
  return rows.map((r) => ch.get(r.id) ?? r.order!);
};
const ascending = (keys: string[]) =>
  keys.every((k, i) => i === 0 || compareKeys(keys[i - 1]!, k) < 0);

describe('orderChanges', () => {
  it('이미 순서대로면 아무것도 바꾸지 않는다', () => {
    expect(orderChanges([a, b, c].map((order, i) => ({ id: `${i}`, order }))).size).toBe(0);
  });
  it('자리를 옮긴 줄만 새 키를 받는다', () => {
    const rows = [
      { id: '4', order: d },
      { id: '1', order: a },
      { id: '2', order: b },
      { id: '3', order: c },
    ];
    expect([...orderChanges(rows).keys()]).toEqual(['4']);
    expect(ascending(apply(rows))).toBe(true);
  });
  it('겹친 키·새 줄·거꾸로 된 순서도 바르게 정렬된다', () => {
    const rows = [
      { id: '1', order: c },
      { id: '2', order: c },
      { id: 'new', order: null },
      { id: '3', order: b },
      { id: '4', order: a },
    ];
    expect(ascending(apply(rows))).toBe(true);
  });
});
