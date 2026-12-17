import { expect, it } from 'vitest';
import { roughLegMin } from './legRough';

it('케이블카: 알려진 노선은 그 시간, 아니면 분당 300m · 페리: 시속 30km (2026-12-17)', () => {
  expect(roughLegMin(['cablecar'], 1.9, ['통영 미륵산 케이블카 하부역'])).toBe(10);
  expect(roughLegMin(['cablecar'], 5.7, ['Ngong Ping 360 Tung Chung'])).toBe(25);
  expect(roughLegMin(['cablecar'], 1.5, ['어느 산'])).toBe(5);
  expect(roughLegMin(['cablecar'], 0.2)).toBe(3);
  expect(roughLegMin(['ferry'], 15)).toBe(30);
  expect(roughLegMin(['ferry'], null)).toBeNull();
  expect(roughLegMin(['car'], 10)).toBeNull();
});
