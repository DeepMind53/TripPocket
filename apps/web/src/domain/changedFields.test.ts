import { changedFields, sameValue } from './changedFields';

describe('changedFields', () => {
  it('고친 칸만 남기고, 비운 칸은 undefined로 남긴다', () => {
    const first = { title: '센소지', memo: '입장료', startTime: '10:00' };
    const patch = changedFields({ title: '센소지', memo: undefined, startTime: '11:00' }, first);
    expect(patch).toEqual({ memo: undefined, startTime: '11:00' });
    expect('memo' in patch).toBe(true);
    expect('title' in patch).toBe(false);
  });
  it('안쪽 객체는 칸 순서가 달라도, 없는 칸과 undefined도 같다', () => {
    expect(sameValue({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2], d: undefined }, a: 1 })).toBe(
      true,
    );
    expect(sameValue([1, 2], [2, 1])).toBe(false);
    expect(sameValue(undefined, null)).toBe(false);
    expect(changedFields({ place: { address: 'x', name: 'y' } }, { place: { name: 'y' } })).toEqual(
      { place: { address: 'x', name: 'y' } },
    );
  });
});
