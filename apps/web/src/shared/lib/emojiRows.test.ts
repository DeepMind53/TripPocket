import { describe, expect, it } from 'vitest';
import { COUNTRY_EMOJIS, COVER_COLORS, DEFAULT_EMOJIS } from './coverColors';
import { emojiRows } from './emojiRows';

describe('여행 이모지·색', () => {
  it('첫 줄은 국기 + 그 나라 10종, 다음 줄은 공통 10종 (순서 고정)', () => {
    const r = emojiRows(['JP']);
    expect(r.country).toEqual(['🇯🇵', '🗼', '🍣', '🍜', '🗻', '🌸', '⛩️', '🍱', '♨️', '🍡', '🦌']);
    expect(r.common).toEqual([...DEFAULT_EMOJIS]);
    // 고른 이모지가 앞으로 옮겨 가지 않는다
    expect(emojiRows(['JP'], '🍣')).toEqual(r);
  });
  it('예전에 고른 이모지는 공통 줄 끝에, 모르는 나라는 국기 + 공통', () => {
    expect(emojiRows(['JP'], '🎡').common.at(-1)).toBe('🎡');
    expect(emojiRows(['ZZ']).country).toHaveLength(1);
    expect(emojiRows([]).country).toEqual([]);
  });
  it('도시 줄이 맨 위, 아래 줄에서 겹치는 것은 빠진다 (2026-12-13)', () => {
    const r = emojiRows(['JP'], undefined, ['🍜', '🍰', '🌃', '⛪']);
    expect(r.city).toEqual(['🍜', '🍰', '🌃', '⛪']);
    expect(r.country).not.toContain('🍜');
    expect(r.country[0]).toBe('🇯🇵');
    expect(emojiRows(['JP']).city).toEqual([]);
  });
  it('나라마다 10종(겹침 없음), 색 30가지는 모두 다르다', () => {
    for (const list of Object.values(COUNTRY_EMOJIS)) {
      expect(list).toHaveLength(10);
      expect(new Set(list).size).toBe(10);
    }
    expect(DEFAULT_EMOJIS).toHaveLength(10);
    expect(new Set(COVER_COLORS.map((c) => c.toLowerCase())).size).toBe(30);
  });
});
