import { buildMp4, type Mp4Color, type Mp4Sample } from '../../domain/mp4';
import { videoScene, videoTimes } from '../../domain/replayVideo';
import { replayTimeline, type ReplayStop } from '../../domain/routeReplay';
import type { FrameMap } from '../../shared/maps/replayMap';
import { drawFramed } from './replayFrame';
import { drawRoute, withFrameMap } from './replayStill';

/** 지도 한 변(화면 px)과 영상 한 변 */
const MAP = 360;
const SIZE = 720;
const BITRATE = 4_000_000;
const KEY_EVERY = 2000;

/** 화면에 재생하지 않고 경로 동영상 만들기 (2026-12-28). 이 브라우저가 못 만들면 null */
export async function makeReplayVideo(
  title: string,
  stops: readonly ReplayStop[],
  onProgress: (f: number) => void,
): Promise<Blob | null> {
  const config = await encoderConfig();
  const mime = recorderMime();
  if (!config && !mime) return null;

  return withFrameMap(stops[0]!, MAP, SIZE / MAP, async (map) => {
    const film = makeFilm(map, title, stops);
    if (config) {
      try {
        return await encode(film, config, onProgress);
      } catch (e) {
        // 기기 인코더가 도중에 실패하면 녹화 방식으로 처음부터
        if (!mime) throw e;
      }
    }
    return record(film, mime!, onProgress);
  });
}

interface Film {
  canvas: HTMLCanvasElement;
  times: number[];
  length: number;
  /** t 시각 장면을 canvas에 그린다 */
  draw: (t: number) => Promise<void>;
}

function makeFilm(map: FrameMap, title: string, stops: readonly ReplayStop[]): Film {
  const { steps, total } = replayTimeline(stops);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d canvas');
  const all = map.cameraFor(stops);
  return {
    canvas,
    ...videoTimes(steps, total),
    draw: async (t) => {
      const { now, camera } = videoScene(stops, steps, t, all, MAP);
      await map.show(camera);
      drawFramed(ctx, map.canvas(), title, () => drawRoute(ctx, map, stops, now, SIZE / MAP));
    },
  };
}

/** 빠른 길: 장면마다 바로 H.264로 — 영상 길이만큼 기다리지 않는다 */
async function encode(
  film: Film,
  config: VideoEncoderConfig,
  onProgress: (f: number) => void,
): Promise<Blob> {
  const { times, length } = film;
  const chunks: { data: Uint8Array; key: boolean }[] = [];
  let avcC: Uint8Array | null = null;
  let color: Mp4Color | undefined;
  let failed: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({ data, key: chunk.type === 'key' });
      const d = meta?.decoderConfig?.description;
      color ??= colorOf(meta?.decoderConfig?.colorSpace);
      if (d && !avcC)
        avcC = ArrayBuffer.isView(d)
          ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice()
          : new Uint8Array(d).slice();
    },
    error: (e) => (failed = e),
  });
  try {
    encoder.configure(config);
    let lastKey = -Infinity;
    for (const [i, t] of times.entries()) {
      await film.draw(t);
      const frame = new VideoFrame(film.canvas, { timestamp: t * 1000 });
      const keyFrame = t - lastKey >= KEY_EVERY;
      if (keyFrame) lastKey = t;
      encoder.encode(frame, { keyFrame });
      frame.close();
      onProgress(i / times.length);
      do await pause();
      while (!failed && encoder.encodeQueueSize > 4);
      if (failed) throw failed;
    }
    await encoder.flush();
    if (failed) throw failed;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (!avcC || chunks.length !== times.length) throw new Error('video frames missing');
  const samples: Mp4Sample[] = chunks.map((c, i) => ({
    ...c,
    duration: (times[i + 1] ?? length) - times[i]!,
  }));
  return new Blob([buildMp4(samples, { width: SIZE, height: SIZE, avcC, color })], {
    type: 'video/mp4',
  });
}

/** 대신하는 길: H.264로 바로 못 만드는 브라우저는 안 보이는 그림판을 영상 길이만큼 녹화 */
async function record(film: Film, mime: string, onProgress: (f: number) => void): Promise<Blob> {
  const { times, length } = film;
  await film.draw(0);
  const stream = film.canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  const done = new Promise<void>((resolve, reject) => {
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => resolve();
    rec.onerror = () => reject(new Error('recording failed'));
  });
  // 그리는 도중에 실패해도 '처리 안 한 오류'로 남지 않게 (아래에서 다시 기다린다)
  done.catch(() => undefined);
  try {
    rec.start();
    const start = performance.now();
    for (const t of times) {
      const late = performance.now() - start - t;
      if (late > 100) continue;
      if (late < 0) await wait(-late);
      await film.draw(t);
      onProgress(t / length);
    }
    await wait(length - (performance.now() - start));
    if (rec.state !== 'inactive') rec.stop();
    await done;
  } finally {
    if (rec.state !== 'inactive') rec.stop();
    stream.getTracks().forEach((k) => k.stop());
  }
  const blob = new Blob(chunks, { type: mime.split(';')[0]! });
  if (!blob.size) throw new Error('empty recording');
  return blob;
}

const COLOR_CODE: Record<string, number> = {
  bt709: 1,
  bt470bg: 5,
  smpte170m: 6,
  'iec61966-2-1': 13,
};
function colorOf(c: VideoColorSpaceInit | undefined): Mp4Color | undefined {
  const primaries = COLOR_CODE[c?.primaries ?? ''];
  const transfer = COLOR_CODE[c?.transfer ?? ''];
  const matrix = COLOR_CODE[c?.matrix ?? ''];
  if (!primaries || !transfer || !matrix) return undefined;
  return { primaries, transfer, matrix, full: !!c?.fullRange };
}

async function encoderConfig(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  // 순서가 바뀌지 않는(B프레임 없는) Baseline만
  for (const codec of ['avc1.42001f', 'avc1.42e01f']) {
    const config: VideoEncoderConfig = {
      codec,
      width: SIZE,
      height: SIZE,
      bitrate: BITRATE,
      framerate: 30,
      avc: { format: 'avc' },
    };
    const ok = await VideoEncoder.isConfigSupported(config).catch(() => null);
    if (ok?.supported) return config;
  }
  return null;
}

function recorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype))
    return undefined;
  return ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) =>
    MediaRecorder.isTypeSupported(m),
  );
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));
/** 화면이 멈추지 않게 잠깐 쉬기 — 다른 탭을 보는 동안에도 늦어지지 않는 방법으로 */
const pause = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      r();
    };
    c.port2.postMessage(0);
  });
