import { describe, expect, it } from 'vitest';
import { seaKey, seaSpotCoords } from './beachSpot';

const at = { lat: 7.8961, lng: 98.2964 };
const item = (title: string, kind: 'place' | 'lodging' | 'cafe' = 'place', name?: string) => ({
  kind,
  title,
  place: { name: name ?? title, coords: at },
});

describe('seaSpotCoords (해변·바다 근처 일정만)', () => {
  it('해변·바다 말이 제목이나 장소 이름에 있으면 좌표', () => {
    expect(seaSpotCoords(item('파통 비치'))).toEqual(at);
    expect(seaSpotCoords(item('점심', 'place', 'Kata Beach Cafe'))).toEqual(at);
    expect(seaSpotCoords(item('바닷가 카페', 'cafe'))).toEqual(at);
    expect(seaSpotCoords(item('스노클링 투어'))).toEqual(at);
    expect(seaSpotCoords(item('광안리 해수욕장'))).toEqual(at);
  });

  it('바다 말이 없거나 좌표가 없거나 숙소면 null', () => {
    expect(seaSpotCoords(item('센소지'))).toBeNull();
    expect(seaSpotCoords(item('파통 비치 리조트', 'lodging'))).toBeNull();
    expect(seaSpotCoords({ kind: 'place', title: '해운대 해변' })).toBeNull();
  });

  it('좌표 키는 소수 둘째 자리', () => {
    expect(seaKey(at)).toBe('7.90,98.30');
  });
});
