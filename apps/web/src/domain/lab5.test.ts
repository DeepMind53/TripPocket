import { bookingDone, doneLast, doneStamp } from './bookingDone';
import { pushSnap, shiftOf, snapOf } from './forecastShift';
import { plusMinutes, timeInsertIndex } from './formTimes';
import { nightQtyOf, withNightQty } from './nightQty';
import { outfitOf } from './outfit';
import { exifShotTime, parseExifDate } from './photoTime';
import { tempBarSpan, tempRange } from './tempBar';

describe('시각 맞춰 끼워 넣기', () => {
  const day = [
    { startTime: '09:00' },
    {},
    { startTime: '12:00' },
    { startTime: '10:00', planId: 'b' },
    { startTime: '15:00' },
  ];
  it('더 늦은 첫 일정 앞 — 시각 없는 일정·다른 플랜은 건너뜀', () => {
    expect(timeInsertIndex(day, '10:30')).toBe(2);
    expect(timeInsertIndex(day, '08:00')).toBe(0);
    expect(timeInsertIndex(day, '13:00')).toBe(4);
    expect(timeInsertIndex(day, '09:30', 'b')).toBe(3);
  });
  it('더 늦은 일정이 없거나 시각이 없으면 맨 뒤', () => {
    expect(timeInsertIndex(day, '18:00')).toBeUndefined();
    expect(timeInsertIndex(day, '')).toBeUndefined();
    expect(timeInsertIndex(day, '12:00')).toBe(4);
  });
  it('머무는 시간 더하기 — 자정 넘으면 23:59', () => {
    expect(plusMinutes('10:40', 30)).toBe('11:10');
    expect(plusMinutes('22:30', 120)).toBe('23:59');
  });
});

describe('오늘 옷차림', () => {
  it('기온별 윗옷과 일교차 겉옷·우산', () => {
    expect(outfitOf({ code: 0, min: 24, max: 31 })).toEqual({ top: 'tee', extras: [], swing: 7 });
    expect(outfitOf({ code: 0, min: 9, max: 20 })).toEqual({
      top: 'long',
      extras: ['jacket'],
      swing: 11,
    });
    expect(outfitOf({ code: 61, min: -3, max: 2 }).extras).toEqual(['umbrella']);
    expect(outfitOf({ code: 61, min: -3, max: 2 }).top).toBe('padding');
  });
  it('시간별 강수 확률이 있으면 그 값으로, 바람이 세면 바람막이', () => {
    const w = {
      code: 61,
      min: 15,
      max: 19,
      windMax: 35,
      hours: { code: [], temp: [], pop: [10, 20] },
    };
    expect(outfitOf(w).extras).toEqual(['windbreaker']);
  });
});

describe('예보 바뀐 날', () => {
  it('비 확률 30%p·최고 4° 이상만', () => {
    expect(shiftOf({ max: 20, min: 10, pop: 10 }, { max: 20, min: 10, pop: 50 })).toEqual({
      kind: 'pop',
      delta: 40,
    });
    expect(shiftOf({ max: 20, min: 10, pop: 10 }, { max: 15, min: 10, pop: 20 })).toEqual({
      kind: 'max',
      delta: -5,
    });
    expect(shiftOf({ max: 20, min: 10, pop: 10 }, { max: 22, min: 10, pop: 30 })).toBeNull();
  });
  it('날이 바뀌면 어제 값이 기준', () => {
    const a = pushSnap(null, '2026-12-23', { max: 10, min: 1, pop: 0 });
    const b = pushSnap(a, '2026-12-23', { max: 11, min: 1, pop: 0 });
    expect(b.prev).toBeUndefined();
    const c = pushSnap(b, '2026-12-24', { max: 5, min: 1, pop: 0 });
    expect(c.prev).toEqual({ max: 11, min: 1, pop: 0 });
    expect(snapOf({ code: 0, min: 1.4, max: 9.6 })).toEqual({ max: 10, min: 1, pop: null });
  });
});

describe('박 수 맞춤 수량', () => {
  it('2박부터, 7개까지, 이미 있으면 그대로', () => {
    expect(nightQtyOf(1)).toBeNull();
    expect(nightQtyOf(3)).toBe(4);
    expect(nightQtyOf(10)).toBe(7);
    const out = withNightQty([{ text: '속옷·양말' }, { text: '여권' }, { text: '내복' }], 4, [
      '내복',
    ]);
    expect(out.map((e) => e.text)).toEqual(['속옷·양말 ×5', '여권', '내복']);
    expect(withNightQty([{ text: '속옷·양말' }], 1)[0]?.text).toBe('속옷·양말');
  });
});

describe('지난 예약', () => {
  const now = new Date('2026-12-24T05:00:00Z'); // 서울 14:00
  it('끝 지점 시간대·시각 기준', () => {
    const flight = { start: { date: '2026-12-24', time: '10:00', timezone: 'Asia/Seoul' } };
    expect(bookingDone(flight, 'Asia/Seoul', now)).toBe(true);
    expect(bookingDone({ start: { date: '2026-12-24', time: '15:00' } }, 'Asia/Seoul', now)).toBe(
      false,
    );
    expect(bookingDone({ start: { date: '2026-12-24' } }, 'Asia/Seoul', now)).toBe(false);
    expect(
      bookingDone(
        { start: { date: '2026-12-20' }, end: { date: '2026-12-23', time: '11:00' } },
        'Asia/Seoul',
        now,
      ),
    ).toBe(true);
  });
  it('도장 글·아래로', () => {
    expect(doneStamp('train')).toBe('boarded');
    expect(doneStamp('lodging')).toBe('checkedOut');
    expect(doneStamp('tour')).toBe('done');
    expect(doneLast([1, 2, 3, 4], (n) => n % 2 === 1)).toEqual([2, 4, 1, 3]);
  });
});

/** 작은 JPEG: SOI + APP1(Exif, TIFF II, IFD0 → Exif IFD → DateTimeOriginal) */
function jpegWithExif(date: string, le = true): ArrayBuffer {
  const tiff: number[] = [];
  const u16 = (n: number) => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) =>
    le
      ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]
      : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  tiff.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  // IFD0 @8: 1 entry (ExifIFD → 26)
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
  // Exif IFD @26: 1 entry (DateTimeOriginal ASCII 20 → 44)
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0));
  for (const ch of `${date}\0`) tiff.push(ch.charCodeAt(0));
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = app1.length + 2;
  const bytes = [0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...app1, 0xff, 0xd9];
  return new Uint8Array(bytes).buffer;
}

describe('사진 찍은 시각', () => {
  it('EXIF DateTimeOriginal (리틀·빅 엔디언)', () => {
    expect(exifShotTime(jpegWithExif('2026:12:24 14:05:33'))).toEqual({
      date: '2026-12-24',
      time: '14:05',
    });
    expect(exifShotTime(jpegWithExif('2025:01:02 08:09:10', false))).toEqual({
      date: '2025-01-02',
      time: '08:09',
    });
  });
  it('JPEG가 아니거나 날짜가 비면 null', () => {
    expect(exifShotTime(new Uint8Array([1, 2, 3, 4]).buffer)).toBeNull();
    expect(parseExifDate('0000:00:00 00:00:00')).toBeNull();
  });
});

describe('기온 범위 막대', () => {
  it('여행 전체 폭에 맞춘 왼쪽·너비', () => {
    const r = tempRange([
      { min: 10, max: 20 },
      { min: 5, max: 25 },
    ])!;
    expect(r).toEqual({ lo: 5, hi: 25 });
    expect(tempBarSpan({ min: 10, max: 20 }, r)).toEqual({ left: 25, width: 50 });
    expect(tempBarSpan({ min: 25, max: 25 }, r)).toEqual({ left: 96, width: 4 });
    expect(tempRange([])).toBeNull();
  });
});
