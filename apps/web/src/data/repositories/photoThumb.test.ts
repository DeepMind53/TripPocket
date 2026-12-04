import { resetLocalDb } from '../dev';
import { db } from '../db';
import { photoRepo } from './photoRepo';

// 브라우저 그림판 흉내 (jsdom에는 없다) — 실제 makeThumb 코드가 돈다
const drawn: [number, number][] = [];
beforeEach(async () => {
  await resetLocalDb();
  drawn.length = 0;
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1600, height: 1200, close() {} }));
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      constructor(
        public width: number,
        public height: number,
      ) {
        drawn.push([width, height]);
      }
      getContext() {
        return { drawImage() {} };
      }
      async convertToBlob() {
        return new Blob(['thumb'], { type: 'image/jpeg' });
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

it('사진을 붙이면 짧은 변 320px 축소판도, 예전 사진은 fillThumbs로 채운다 (docs/35 A2)', async () => {
  const added = await photoRepo.add({
    tripId: 't',
    itemId: 'i',
    kind: 'photo',
    blob: new Blob(['abc']),
  });
  expect(added.thumb).toBeDefined();
  expect(drawn[0]).toEqual([427, 320]);
  await db.photos.add({
    id: 'old',
    tripId: 't',
    itemId: 'i',
    kind: 'photo',
    blob: new Blob(['x']),
    createdAt: 'x',
  });
  // 화면을 닫았으면 만들지 않는다
  await photoRepo.fillThumbs(await db.photos.toArray(), () => false);
  expect((await db.photos.get('old'))?.thumb).toBeUndefined();
  await photoRepo.fillThumbs(await db.photos.toArray());
  expect((await db.photos.get('old'))?.thumb).toBeDefined();
});
