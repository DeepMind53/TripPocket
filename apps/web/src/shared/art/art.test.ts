import { ART, artMarkup, picName, picRows, picSrc } from './index';
import { CITY_PICS, COUNTRY_PICS, PICS } from './pics';
import { CITIES } from '../../data/cities';

describe('예전 직접 그린 SVG 그림 (이미 고른 여행 표시용)', () => {
  it('id는 저장값 art:<id>가 16자를 넘지 않는다', () => {
    for (const id of Object.keys(ART)) expect(`art:${id}`.length, id).toBeLessThanOrEqual(16);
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

describe('사진을 보고 만든 그림 (실물·스케치)', () => {
  it('목록의 도시는 실제 도시, 그림 code는 모두 있고 이름이 있다', () => {
    const ids = new Set(CITIES.map((c) => c.id));
    for (const [city, list] of Object.entries(CITY_PICS)) {
      expect(ids.has(city), city).toBe(true);
      for (const code of list) expect(picName(code), code).not.toBe('');
    }
    for (const list of Object.values(COUNTRY_PICS))
      for (const code of list) expect(PICS[code], code).toBeDefined();
  });

  it('저장값 art:<code>-<p|s>는 16자 이내, 파일 주소는 public/art 안', () => {
    const code = Object.keys(PICS)[0]!;
    expect(`art:${code}-p`.length).toBeLessThanOrEqual(16);
    expect(picSrc(`${code}-p`)).toMatch(new RegExp(`^/art/${code}-p\\.[0-9a-f]{6}\\.webp$`));
    expect(picSrc(`${code}-s`)).toMatch(/-s\.[0-9a-f]{6}\.webp$/);
    expect(picSrc(`${code}-x`)).toBeNull();
    expect(picSrc('0000000-p')).toBeNull();
  });

  it('도시 줄과 나라 줄은 겹치지 않는다', () => {
    const [city] = Object.keys(CITY_PICS);
    const cc = CITIES.find((c) => c.id === city)!.cc;
    const rows = picRows([city!], [cc]);
    expect(rows.city).toEqual(CITY_PICS[city!]);
    for (const c of rows.country) expect(rows.city).not.toContain(c);
  });
});
