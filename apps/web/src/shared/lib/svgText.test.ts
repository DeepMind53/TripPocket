import { fitText, textWidth } from './svgText';

it('긴 글자는 먼저 줄이고, 그래도 길면 … 로 자른다 (docs/35 A12)', () => {
  expect(textWidth('도쿄', 20)).toBe(40);
  expect(textWidth('ab', 10)).toBe(12);
  expect(fitText('도쿄 가을여행', 240, 20, 14)).toEqual({ text: '도쿄 가을여행', size: 20 });
  const mid = fitText('홋카이도 겨울 눈꽃 축제 여행', 240, 20, 14);
  expect(mid.size).toBeLessThan(20);
  expect(mid.text).toBe('홋카이도 겨울 눈꽃 축제 여행');
  const long = fitText('가족과 함께 떠나는 스페인 포르투갈 모로코 한 달 일주 여행', 240, 20, 14);
  expect(long.size).toBe(14);
  expect(long.text.endsWith('…')).toBe(true);
  expect(textWidth(long.text, 14)).toBeLessThanOrEqual(240);
});
