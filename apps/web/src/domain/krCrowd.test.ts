import { describe, expect, it } from 'vitest';
import { crowdKeys, crowdRateOf, sigunguOf, sigunguOfName } from './krCrowd';

describe('주소 → 시군구 코드 (기기 안에서만)', () => {
  it('시도 + 시군구', () => {
    expect(sigunguOf('서울특별시 종로구 사직로 161')).toBe('11110');
    expect(sigunguOf('서울 종로구 사직로 161')).toBe('11110');
    expect(sigunguOf('대한민국 서울특별시 중구 세종대로 110')).toBe('11140');
    expect(sigunguOf('제주특별자치도 제주시 1100로')).toBe('50110');
    expect(sigunguOf('제주 서귀포시 중문관광로')).toBe('50130');
    expect(sigunguOf('강원 강릉시 창해로')).toBe('51150');
    expect(sigunguOf('경기도 수원시 팔달구 정조로')).toBe('41115');
    expect(sigunguOf('세종특별자치시 한누리대로 2130')).toBe('36110');
  });

  it('시도 없이도 하나뿐인 이름은 찾고, 겹치거나 구까지 없으면 모름', () => {
    expect(sigunguOf('제주시 애월읍')).toBe('50110');
    expect(sigunguOf('중구 세종대로')).toBeNull();
    expect(sigunguOf('경기 수원시 정조로')).toBeNull();
    expect(sigunguOf('Jongno-gu, Seoul')).toBeNull();
    expect(sigunguOf('')).toBeNull();
  });

  it('여행지 이름 → 시군구 (하나로 정해질 때만)', () => {
    expect(sigunguOfName('강릉')).toBe('51150');
    expect(sigunguOfName('제주')).toBe('50110');
    expect(sigunguOfName('서울')).toBeNull();
  });
});

describe('장소 이름 ↔ 관광지 이름', () => {
  const data = {
    days: ['2026-12-12', '2026-12-13'],
    spots: [
      { name: '경복궁', rates: [98, 77] },
      { name: '거슨세미(세미오름, 샘오름)', rates: [50, null] },
      { name: '관덕정(제주)', rates: [40, 41] },
      { name: '거문오름 [세계자연유산]', rates: [30, 31] },
    ],
  };

  it('괄호·대괄호 설명은 빼고, 괄호 안 다른 이름도 찾는다', () => {
    expect(crowdKeys('거슨세미(세미오름, 샘오름)')).toEqual(['거슨세미', '세미오름', '샘오름']);
    expect(crowdKeys('관덕정(제주)')).toEqual(['관덕정']);
    expect(crowdKeys('거문오름 [세계자연유산]')).toEqual(['거문오름']);
  });

  it('같은 이름이거나 장소 이름이 관광지 이름을 품으면 그날 값', () => {
    expect(crowdRateOf('경복궁', '2026-12-12', data)).toBe(98);
    expect(crowdRateOf('경복궁 (Gyeongbokgung)', '2026-12-13', data)).toBe(77);
    expect(crowdRateOf('샘오름', '2026-12-12', data)).toBe(50);
    expect(crowdRateOf('거문오름 탐방', '2026-12-13', data)).toBe(31);
    // 그날 값 없음·날짜 밖·맞는 곳 없음
    expect(crowdRateOf('샘오름', '2026-12-13', data)).toBeNull();
    expect(crowdRateOf('경복궁', '2027-01-30', data)).toBeNull();
    expect(crowdRateOf('창덕궁', '2026-12-12', data)).toBeNull();
    expect(crowdRateOf('궁', '2026-12-12', data)).toBeNull();
  });
});
