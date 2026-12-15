import { describe, expect, it } from 'vitest';
import { conceptsMark, parseConcepts, toggleConcept, tripRing } from './tripCover';

describe('여행 카드 표지 컨셉 (2026-12-15)', () => {
  it('저장값: 고른 순서대로 글자 하나씩, 4개까지, 없으면 undefined', () => {
    expect(conceptsMark(['food', 'rest'])).toBe('c:fr');
    expect(conceptsMark(['food', 'rest', 'city', 'nature', 'family'])).toBe('c:frcn');
    expect(conceptsMark([])).toBeUndefined();
    expect(conceptsMark(['family', 'activity'])!.length).toBeLessThanOrEqual(16);
  });

  it('읽기: 새 값·옛 한 개짜리 값, 모르는 값·다른 표시는 빈 목록', () => {
    expect(parseConcepts('c:ya')).toEqual(['family', 'activity']);
    expect(parseConcepts('concept:rest')).toEqual(['rest']);
    expect(parseConcepts('concept:x')).toEqual([]);
    expect(parseConcepts('c:zz')).toEqual([]);
    expect(parseConcepts('icon:plane')).toEqual([]);
    expect(parseConcepts(undefined)).toEqual([]);
  });

  it('누르면 더하고 다시 누르면 빼고, 4개면 더하지 않는다', () => {
    expect(toggleConcept(['food'], 'rest')).toEqual(['food', 'rest']);
    expect(toggleConcept(['food', 'rest'], 'food')).toEqual(['rest']);
    expect(toggleConcept(['food', 'rest', 'city', 'nature'], 'family')).toHaveLength(4);
  });

  it('진행 고리: 출발 30일 전부터 차오르고, 여행 중엔 며칠째, 지나면 다 참', () => {
    const t = { startDate: '2026-03-10', endDate: '2026-03-13' };
    expect(tripRing(t, '2026-01-01')).toEqual({ stage: 'before', ratio: 0 });
    expect(tripRing(t, '2026-02-23')).toEqual({ stage: 'before', ratio: 0.5 });
    expect(tripRing(t, '2026-03-10')).toEqual({ stage: 'during', ratio: 0.25 });
    expect(tripRing(t, '2026-03-13')).toEqual({ stage: 'during', ratio: 1 });
    expect(tripRing(t, '2026-03-20')).toEqual({ stage: 'past', ratio: 1 });
    expect(tripRing({ ...t, undated: true }, '2026-03-11')).toBeNull();
  });
});
