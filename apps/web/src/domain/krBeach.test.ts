import { describe, expect, it } from 'vitest';
import { beachKeys, krBeachOf, krBeaches } from './krBeach';

describe('국내 공식 해수욕장 찾기 (기상청 15102239)', () => {
  it('표: 번호·이름·좌표가 모두 있다', () => {
    const all = krBeaches();
    expect(all.length).toBeGreaterThan(300);
    expect(all.every((b) => b.num > 0 && b.name && b.lat > 32 && b.lat < 39)).toBe(true);
    expect(new Set(all.map((b) => b.num)).size).toBe(all.length);
  });

  it('이름 키: 띄어쓰기·해수욕장/해변 빼고, 괄호 안 다른 이름도 (지역 괄호는 뺌)', () => {
    expect(beachKeys('을왕리 해수욕장')).toEqual(['을왕리']);
    expect(beachKeys('월정리해변(월정리해수욕장)')).toEqual(['월정리']);
    expect(beachKeys('하트해변(하누넘해수욕장)')).toEqual(['하트', '하누넘']);
    expect(beachKeys('송도해변(포항)')).toEqual(['송도']);
  });

  it('이름이 들어 있고 5km 안이면 그 해수욕장, 같은 이름은 가까운 쪽', () => {
    const eul = krBeaches().find((b) => b.name === '을왕리 해수욕장')!;
    expect(krBeachOf('을왕리해수욕장 산책', { lat: eul.lat + 0.01, lng: eul.lng })?.num).toBe(
      eul.num,
    );
    // 이름은 맞지만 멀리(서울) → 없음
    expect(krBeachOf('을왕리 해수욕장', { lat: 37.57, lng: 126.98 })).toBeNull();
    // 가까워도 이름이 없으면 없음
    expect(krBeachOf('바닷가 카페', { lat: eul.lat, lng: eul.lng })).toBeNull();
    // 포항 송도 vs 부산 송도 — 좌표로 가른다
    const songdo = krBeaches().filter((b) => b.keys.includes('송도'));
    expect(songdo.length).toBeGreaterThan(1);
    for (const s of songdo) expect(krBeachOf('송도 해변', s)?.num).toBe(s.num);
  });
});
