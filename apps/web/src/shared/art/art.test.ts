import { ART, CITY_ART, COUNTRY_ART, artMarkup, artRows } from './index';
import { CITIES } from '../../data/cities';

describe('직접 그린 여행 그림', () => {
  it('id는 저장값 art:<id>가 16자를 넘지 않게 12자 이내, 그림마다 이름·이모지가 있다', () => {
    for (const [id, a] of Object.entries(ART)) {
      expect(`art:${id}`.length, id).toBeLessThanOrEqual(16);
      expect(a.name, id).not.toBe('');
      expect(a.emoji, id).not.toBe('');
    }
  });

  it('한국 도시 50곳 모두 그림이 1~5개, 나라 그림은 5개 이상, 없는 그림을 가리키지 않는다', () => {
    const kr = CITIES.filter((c) => c.cc === 'KR');
    for (const c of kr) {
      const list = CITY_ART[c.id] ?? [];
      expect(list.length, c.id).toBeGreaterThanOrEqual(1);
      expect(list.length, c.id).toBeLessThanOrEqual(5);
    }
    for (const list of [...Object.values(CITY_ART), ...Object.values(COUNTRY_ART)])
      for (const id of list) expect(ART[id], id).toBeDefined();
    expect(COUNTRY_ART.KR!.length).toBeGreaterThanOrEqual(5);
  });

  it('모든 그림이 쓰인다 (도시나 나라 줄 어딘가에)', () => {
    const used = new Set([...Object.values(CITY_ART), ...Object.values(COUNTRY_ART)].flat());
    for (const id of Object.keys(ART)) expect(used.has(id), id).toBe(true);
  });

  it('도시 줄과 나라 줄은 겹치지 않는다', () => {
    const { city, country } = artRows(['jeonju'], ['KR']);
    expect(city).toEqual(['k-bibim', 'k-hanok', 'k-makgeolli']);
    expect(country).toEqual(['k-palace', 'k-hahoe', 'k-blossom']);
  });

  it('SVG 글: 바깥 틀 + 스크립트·이벤트 속성 없음', () => {
    expect(artMarkup('nope')).toBeNull();
    for (const id of Object.keys(ART)) {
      const svg = artMarkup(id)!;
      expect(svg.startsWith('<svg viewBox="0 0 96 96"'), id).toBe(true);
      expect(svg, id).not.toMatch(/<script|\son[a-z]+=|javascript:|href=/i);
    }
  });
});
