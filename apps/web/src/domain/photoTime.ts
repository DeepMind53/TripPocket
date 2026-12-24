/**
 * 사진 찍은 시각 (실험실 5차 2026-12-24): JPEG EXIF의 DateTimeOriginal(0x9003)을 읽는다 — 라이브러리 없이 필요한 칸만.
 * 카메라 시계 그대로(현지 벽시계 시각)라 시간대 변환은 하지 않는다. 못 읽으면 null
 */
export interface ShotTime {
  date: string;
  time: string;
}

const EXIF_IFD = 0x8769;
const DATE_ORIGINAL = 0x9003;
const DATE_TIME = 0x0132;

export function exifShotTime(buf: ArrayBuffer): ShotTime | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    const marker = v.getUint16(off);
    if ((marker & 0xff00) !== 0xff00) return null;
    const len = v.getUint16(off + 2);
    // APP1 "Exif\0\0"
    if (marker === 0xffe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966) {
      return readTiff(v, off + 10, Math.min(v.byteLength, off + 2 + len));
    }
    if (marker === 0xffda) return null; // 그림 자료 시작 — EXIF 없음
    off += 2 + len;
  }
  return null;
}

function readTiff(v: DataView, base: number, end: number): ShotTime | null {
  if (base + 8 > end) return null;
  const order = v.getUint16(base);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const le = order === 0x4949;
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);
  const entries = (ifd: number) => {
    const at = base + ifd;
    if (at + 2 > end) return [];
    const n = u16(at);
    const out: { tag: number; count: number; value: number }[] = [];
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12;
      if (e + 12 > end) break;
      out.push({ tag: u16(e), count: u32(e + 4), value: u32(e + 8) });
    }
    return out;
  };
  const ascii = (e: { count: number; value: number }) => {
    const at = base + e.value;
    if (e.count < 19 || at + 19 > end) return null;
    let s = '';
    for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(at + i));
    return parseExifDate(s);
  };
  const ifd0 = entries(u32(base + 4));
  const exifPtr = ifd0.find((e) => e.tag === EXIF_IFD);
  const original = exifPtr
    ? entries(exifPtr.value).find((e) => e.tag === DATE_ORIGINAL)
    : undefined;
  const fallback = ifd0.find((e) => e.tag === DATE_TIME);
  return (original && ascii(original)) ?? (fallback && ascii(fallback)) ?? null;
}

/** "2026:12:24 14:05:33" → { date: 2026-12-24, time: 14:05 } */
export function parseExifDate(s: string): ShotTime | null {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(s);
  if (!m || m[1] === '0000') return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}
