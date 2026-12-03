import { describe, expect, it } from 'vitest';
import { cleanStamp, iconMark, parseTripMark, stampMark, stampSuggestions } from './tripMark';

describe('여행 표시 (선 아이콘·글자 도장)', () => {
  it('저장값을 읽는다 — 모르는 값은 이모지로', () => {
    expect(parseTripMark(iconMark('plane'))).toEqual({ kind: 'icon', name: 'plane' });
    expect(parseTripMark(stampMark('nrt'))).toEqual({ kind: 'stamp', text: 'NRT' });
    expect(parseTripMark('icon:rocket')).toBeNull();
    expect(parseTripMark('stamp:  ')).toBeNull();
    expect(parseTripMark(undefined)).toBeNull();
  });
  it('도장 글자는 공백 빼고 3자까지', () => {
    expect(cleanStamp(' 오 사 카 성')).toBe('오사카');
    expect(cleanStamp('paris')).toBe('PAR');
  });
  it('도장 후보: 짧은 여행지 이름 → 나라 코드', () => {
    expect(
      stampSuggestions([
        { name: '도쿄', kind: 'city', countryCode: 'JP' },
        { name: '샌프란시스코', kind: 'city', countryCode: 'US' },
        { name: '오사카', kind: 'city', countryCode: 'JP' },
      ]),
    ).toEqual(['도쿄', '오사카', 'JP', 'US']);
  });
});
