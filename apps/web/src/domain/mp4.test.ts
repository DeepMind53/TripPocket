import { expect, it } from 'vitest';
import { buildMp4 } from './mp4';

it('MP4 묶기: 목차가 앞에 있고, 조각 위치·길이가 실제 내용과 맞는다', () => {
  const file = buildMp4(
    [
      { data: new Uint8Array([1, 2, 3]), duration: 200, key: true },
      { data: new Uint8Array([4, 5]), duration: 33, key: false },
    ],
    { width: 720, height: 720, avcC: new Uint8Array([1, 66, 0, 31]) },
  );
  const view = new DataView(file.buffer);
  const top: [string, number][] = [];
  for (let at = 0; at < file.length; at += view.getUint32(at))
    top.push([String.fromCharCode(...file.slice(at + 4, at + 8)), at]);
  expect(top.map(([t]) => t)).toEqual(['ftyp', 'moov', 'mdat']);
  const find = (type: string) => {
    for (let i = 0; i < file.length; i++)
      if (String.fromCharCode(...file.slice(i, i + 4)) === type) return i + 4;
    throw new Error(type);
  };
  const offset = view.getUint32(find('stco') + 8);
  expect([...file.slice(offset)]).toEqual([1, 2, 3, 4, 5]);
  // 전체 길이(ms)
  expect(view.getUint32(find('mvhd') + 16)).toBe(233);
  // 처음 화면부터 다시 찾을 수 있는 조각은 첫 번째뿐
  expect(view.getUint32(find('stss') + 4)).toBe(1);
});
