import { describe, expect, it } from 'vitest';
import { isChosungQuery, matchesChosung } from './chosung';

describe('초성으로 찾기', () => {
  it('초성만 친 검색어만 초성으로 견준다', () => {
    expect(isChosungQuery('ㄷㅋ')).toBe(true);
    expect(isChosungQuery('도ㅋ')).toBe(false);
    expect(matchesChosung('ㄷㅋ', '도쿄')).toBe(true);
    expect(matchesChosung('ㅁㅅㅁㅈ', '미세먼지·자외선 안내')).toBe(true);
    expect(matchesChosung('ㅂㅅ', '도쿄')).toBe(false);
    expect(matchesChosung('도쿄', '도쿄')).toBe(false);
  });
});
