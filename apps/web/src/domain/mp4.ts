/**
 * H.264 조각을 MP4 한 파일로 묶기 (2026-12-28, 여행 경로 동영상): 소리 없는 영상 한 줄만.
 * 라이브러리 없이 — 목차(moov)를 앞에 두어 받자마자 재생된다
 */
export interface Mp4Sample {
  data: Uint8Array;
  /** 보이는 시간 (ms) */
  duration: number;
  key: boolean;
}

/** 색 표준 번호 (ISO 23091-2). 안 적으면 재생기가 짐작해 색이 달라 보인다 */
export interface Mp4Color {
  primaries: number;
  transfer: number;
  matrix: number;
  full: boolean;
}

type Part = number[] | Uint8Array;

const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const zeros = (n: number) => new Array<number>(n).fill(0);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

function join(parts: readonly Part[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const box = (type: string, ...parts: Part[]) => {
  const body = join(parts);
  return join([u32(body.length + 8), ascii(type), body]);
};
/** 회전·확대 없음 */
const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000].flatMap(u32);

export function buildMp4(
  samples: readonly Mp4Sample[],
  video: { width: number; height: number; avcC: Uint8Array; color?: Mp4Color | undefined },
): Uint8Array<ArrayBuffer> {
  const { width, height, avcC, color } = video;
  const total = samples.reduce((n, s) => n + s.duration, 0);
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));
  const ftyp = box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41'));

  const moov = (offset: number) => {
    const avc1 = box(
      'avc1',
      zeros(6),
      u16(1),
      zeros(16),
      u16(width),
      u16(height),
      u32(0x480000),
      u32(0x480000),
      u32(0),
      u16(1),
      zeros(32),
      u16(24),
      u16(0xffff),
      box('avcC', avcC),
      color
        ? box('colr', ascii('nclx'), u16(color.primaries), u16(color.transfer), u16(color.matrix), [
            color.full ? 128 : 0,
          ])
        : [],
    );
    const stbl = box(
      'stbl',
      box('stsd', u32(0), u32(1), avc1),
      box(
        'stts',
        u32(0),
        u32(samples.length),
        samples.flatMap((s) => [...u32(1), ...u32(s.duration)]),
      ),
      box('stss', u32(0), u32(keys.length), keys.flatMap(u32)),
      box('stsc', u32(0), u32(1), u32(1), u32(samples.length), u32(1)),
      box(
        'stsz',
        u32(0),
        u32(0),
        u32(samples.length),
        samples.flatMap((s) => u32(s.data.length)),
      ),
      box('stco', u32(0), u32(1), u32(offset)),
    );
    const minf = box(
      'minf',
      box('vmhd', u32(1), zeros(8)),
      box('dinf', box('dref', u32(0), u32(1), box('url ', u32(1)))),
      stbl,
    );
    const mdia = box(
      'mdia',
      box('mdhd', u32(0), u32(0), u32(0), u32(1000), u32(total), u16(0x55c4), u16(0)),
      box('hdlr', u32(0), u32(0), ascii('vide'), zeros(12), ascii('video'), [0]),
      minf,
    );
    const tkhd = box(
      'tkhd',
      u32(3),
      u32(0),
      u32(0),
      u32(1),
      u32(0),
      u32(total),
      zeros(16),
      MATRIX,
      u32(width * 65536),
      u32(height * 65536),
    );
    const mvhd = box(
      'mvhd',
      u32(0),
      u32(0),
      u32(0),
      u32(1000),
      u32(total),
      u32(65536),
      u16(256),
      zeros(10),
      MATRIX,
      zeros(24),
      u32(2),
    );
    return box('moov', mvhd, box('trak', tkhd, mdia));
  };

  // 목차 크기는 위치 값과 상관없이 같다 — 한 번 재고 진짜 위치로 다시 만든다
  const offset = ftyp.length + moov(0).length + 8;
  const size = samples.reduce((n, s) => n + s.data.length, 0);
  return join([ftyp, moov(offset), u32(size + 8), ascii('mdat'), ...samples.map((s) => s.data)]);
}
