import type { Trip } from '@trippocket/shared';
import { Car, Footprints, Plane, TrainFront, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  replayAt,
  replaySky,
  replaySummary,
  replayTimeline,
  nextSpeed,
  type ReplayMode,
  type ReplaySpeed,
  type ReplayPhase,
  type ReplayStop,
} from '../../domain/routeReplay';
import { formatDistance } from '@trippocket/shared';
import { useTranslation } from '../../i18n';
import type { ReplayMapHandle, ReplaySegment } from '../../shared/maps/replayMap';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';
import { ReplayControls } from './ReplayControls';
import { ReplayStopCard } from './ReplayStopCard';
import { ReplayPhotoStrip } from './ReplayPhotoStrip';
import { ReplaySummaryCard } from './ReplaySummaryCard';
import { ReplayWeather } from './ReplayWeather';
import { useReplayData } from './useReplayData';

const MODE_ICON: Record<ReplayMode, LucideIcon> = {
  walk: Footprints,
  car: Car,
  train: TrainFront,
  plane: Plane,
};
const ZOOM: Record<ReplayMode, number> = { walk: 15, car: 13, train: 11, plane: 11.5 };
const colorOf = (day: number) => DAY_LINE_HEX[day % DAY_COLORS]!;
const PhotoViewer = lazy(() =>
  import('../photos/PhotoViewer').then((m) => ({ default: m.PhotoViewer })),
);

export interface ReplayRecorder {
  start: (canvas: HTMLCanvasElement) => void;
  stop: () => void;
}

/**
 * 실험실 "여행 경로 다시 보기" 지도 재생 (2026-12-23 사용자 요청, 제안 1~4 모두):
 * 1) 연한 도시 지도 위에서 일차 색 동선이 순서대로 그려지고 이동수단 점이 따라간다, 날이 바뀌면 자막
 * 2) 도착하면 추억 카드(사진·시간), 자막에 그날 한 줄 기록
 * 3) 그 시각 실제 날씨가 비·눈이면 지도 위에 내리고, 저녁이면 어둡게
 * 4) 재생·일시정지·2배·일차 건너뛰기·진행 막대, 마지막 요약, 비행기 구간은 멀어졌다 다가가기, 이미지·동영상 저장
 * 지도를 못 불러오면 onFail (그림으로 대신)
 */
export function ReplayPlayer({
  trip,
  stops,
  dates,
  onFail,
  recorder,
  onReady,
  samplePhotos,
}: {
  trip: Trip;
  stops: readonly ReplayStop[];
  dates: readonly string[];
  onFail: () => void;
  /** 동영상 저장 중이면 처음부터 녹화하고 끝나면 멈춘다 */
  recorder?: ReplayRecorder | null;
  /** 지도 그림판 (이미지 저장) */
  onReady?: (canvas: HTMLCanvasElement | null) => void;
  /** 실험실 샘플: 기기 사진 대신 보여 줄 사진 (일정 id → 주소) */
  samplePhotos?: ReadonlyMap<string, string[]>;
}) {
  const { t } = useTranslation();
  const data = useReplayData(trip, dates, !!samplePhotos);
  const { noteByDate, codes, entries } = data;
  const photos = samplePhotos ?? data.photos;
  const { steps, total } = useMemo(() => replayTimeline(stops), [stops]);
  const sum = useMemo(() => replaySummary(stops), [stops]);
  const photoCount = useMemo(
    () => stops.reduce((n, s) => n + (photos.get(s.id)?.length ?? 0), 0),
    [stops, photos],
  );
  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const mapEl = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const [dotEl] = useState(() => document.createElement('div'));
  const [map, setMap] = useState<ReplayMapHandle | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  /** 추억 카드 사진을 크게 보는 중 (그동안 멈춘다) */
  const [viewer, setViewer] = useState<{ item: string; i: number; resume: boolean } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  /** 화면 밖으로 나가 저절로 멈췄는지 — 다시 보이면 이어서 (2026-12-23, 배터리) */
  const autoPaused = useRef(false);
  const [at, setAt] = useState<{ i: number; phase: ReplayPhase }>({ i: 0, phase: 'caption' });
  const tRef = useRef(0);
  const camFor = useRef(-1);
  const fitted = useRef(false);

  // 지도 붙이기 (누를 때만 불러온다)
  useEffect(() => {
    const el = mapEl.current;
    const first = stops[0];
    if (!el || !first) return;
    let alive = true;
    let handle: ReplayMapHandle | null = null;
    void import('../../shared/maps/replayMap')
      .then((m) => m.mountReplayMap(el, first, dotEl))
      .then((h) => {
        if (!alive) return h.destroy();
        handle = h;
        setMap(h);
        onReady?.(h.canvas());
      })
      .catch(() => alive && onFail());
    return () => {
      alive = false;
      handle?.destroy();
      onReady?.(null);
    };
  }, [stops, dotEl]); // eslint-disable-line react-hooks/exhaustive-deps -- 장소가 바뀔 때만 다시 붙인다

  // t 시각 모습 그리기
  const paint = (h: ReplayMapHandle, t: number, jump: boolean) => {
    const now = replayAt(steps, t);
    const cur = stops[now.i]!;
    const prev = stops[now.i - 1];
    // 지나온 길: 같은 날끼리 한 선, 날마다 일차 색
    const segs: ReplaySegment[] = [];
    const upto = now.phase === 'move' || now.phase === 'caption' ? now.i - 1 : now.i;
    for (let k = 1; k <= upto; k++) {
      const a = stops[k - 1]!;
      const b = stops[k]!;
      segs.push({
        coords: [
          [a.lng, a.lat],
          [b.lng, b.lat],
        ],
        color: colorOf(b.day),
      });
    }
    let dot: [number, number] = [cur.lng, cur.lat];
    if (prev && now.phase === 'move') {
      const f = now.f;
      dot = [prev.lng + (cur.lng - prev.lng) * f, prev.lat + (cur.lat - prev.lat) * f];
      segs.push({ coords: [[prev.lng, prev.lat], dot], color: colorOf(cur.day) });
    } else if (prev && now.phase === 'caption') {
      dot = [prev.lng, prev.lat];
    }
    h.setRoute(segs);
    h.setStops(
      stops.slice(0, upto + 1).map((s) => ({ lng: s.lng, lat: s.lat, color: colorOf(s.day) })),
    );
    h.setDot(dot[0], dot[1]);
    // 카메라: 다음 장소로 이동을 시작할 때 한 번 (건너뛰면 바로 그 자리)
    if (now.phase === 'end') {
      if (!fitted.current) {
        fitted.current = true;
        h.fit(stops, jump || reduce ? 0 : 1500);
      }
    } else {
      fitted.current = false;
      const step = steps[now.i]!;
      const target = now.phase === 'caption' && prev ? prev : cur;
      if (jump) {
        camFor.current = now.phase === 'caption' ? -1 : now.i;
        h.moveCamera(target, { zoom: ZOOM[cur.mode], duration: 0, fly: false });
      } else if (now.phase !== 'caption' && camFor.current !== now.i) {
        camFor.current = now.i;
        const dur = reduce ? 0 : Math.max(400, (step.arrive - step.moveStart) / speed);
        h.moveCamera(cur, { zoom: ZOOM[cur.mode], duration: dur, fly: cur.mode === 'plane' });
      }
    }
    if (fillRef.current) fillRef.current.style.width = `${Math.min(100, (t / total) * 100)}%`;
    setAt((o) => (o.i === now.i && o.phase === now.phase ? o : { i: now.i, phase: now.phase }));
  };

  // 재생 루프
  useEffect(() => {
    if (!map) return;
    paint(map, tRef.current, true);
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      tRef.current = Math.min(total, tRef.current + (now - last) * speed);
      last = now;
      paint(map, tRef.current, false);
      if (tRef.current >= total) {
        setPlaying(false);
        recorder?.stop();
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [map, playing, speed]); // eslint-disable-line react-hooks/exhaustive-deps -- paint는 매번 새로 만들어진다

  // 동영상 저장: 처음부터 녹화
  useEffect(() => {
    if (!map || !recorder) return;
    tRef.current = 0;
    camFor.current = -1;
    fitted.current = false;
    recorder.start(map.canvas());
    // 처음 모습으로 돌리고, 멈춰 있었으면 다시 재생 (다음 프레임에)
    const raf = requestAnimationFrame(() => {
      paint(map, 0, true);
      setPlaying(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [map, recorder]); // eslint-disable-line react-hooks/exhaustive-deps -- 녹화를 시작할 때만

  // 화면 밖으로 스크롤하면 멈추고, 다시 보이면 이어서 (녹화 중에는 계속)
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        if (!e.isIntersecting && playing && !recorder) {
          autoPaused.current = true;
          setPlaying(false);
        } else if (e.isIntersecting && autoPaused.current) {
          autoPaused.current = false;
          setPlaying(true);
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [playing, recorder]);

  const seek = (t: number) => {
    tRef.current = Math.max(0, Math.min(total - 1, t));
    camFor.current = -1;
    fitted.current = false;
    if (map) paint(map, tRef.current, true);
  };
  const dayStartAt = (day: number) => steps.find((s) => stops[s.i]!.day === day)?.captionStart;
  const dayList = sum.days.map((d) => d.day);
  const curDay = stops[at.i]?.day ?? 0;
  const stepDay = (dir: -1 | 1) => {
    const k = dayList.indexOf(curDay) + dir;
    const day = dayList[Math.max(0, Math.min(dayList.length - 1, k))];
    const t0 = day === undefined ? undefined : dayStartAt(day);
    if (t0 !== undefined) seek(t0);
  };
  const shares = sum.days.map((d) => {
    const s0 = dayStartAt(d.day) ?? 0;
    const next = sum.days.find((x) => x.day > d.day);
    const s1 = next ? (dayStartAt(next.day) ?? total) : total;
    return { day: d.day, share: (s1 - s0) / total };
  });

  const cur = stops[at.i];
  const hour = cur?.time ? Number(cur.time.slice(0, 2)) : 12;
  const sky = cur && at.phase !== 'end' ? replaySky(codes[cur.date]?.[hour]) : null;
  const night = at.phase !== 'end' && (hour >= 18 || hour < 6);
  const dayInfo = sum.days.find((d) => d.day === curDay);
  const Icon = MODE_ICON[cur?.mode ?? 'walk'];

  return (
    <div ref={boxRef} className="flex flex-col gap-3">
      <div className="relative h-[360px] overflow-hidden rounded-card border border-line bg-bg-subtle">
        {/* 지도 라이브러리 CSS가 position: relative를 덮어써 inset만으로는 높이가 0 — 크기를 직접 (2026-12-23) */}
        <div ref={mapEl} className="absolute inset-0 size-full" aria-hidden="true" />
        {/* 저녁 일정은 조금 어둡게 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#0b1530] transition-opacity duration-700"
          style={{ opacity: night ? 0.28 : 0 }}
        />
        <ReplayWeather sky={sky} />
        {!map && (
          <p className="absolute inset-0 grid place-items-center text-caption text-fg-muted">
            {t('routeReplay.loadingMap')}
          </p>
        )}
        {map && at.phase === 'caption' && cur && (
          <div className="tp-roll absolute inset-x-6 top-6 flex flex-col items-center gap-1 rounded-card bg-surface/90 px-4 py-3 text-center shadow-lg backdrop-blur-md">
            <span
              className="rounded-full px-3 py-0.5 text-caption font-semibold text-white"
              style={{ background: colorOf(curDay) }}
            >
              {t('routeReplay.day', { day: curDay + 1 })}
            </span>
            <span className="tabular text-body-2 font-semibold">
              {t('routeReplay.dayCaption', {
                n: dayInfo?.places ?? 0,
                km: formatDistance(dayInfo?.km ?? 0),
              })}
            </span>
            {noteByDate.get(cur.date) && (
              <span className="line-clamp-2 text-caption text-fg-sub">
                “{noteByDate.get(cur.date)}”
              </span>
            )}
          </div>
        )}
        {map && at.phase === 'stay' && cur && <ReplayStopCard stop={cur} />}
        {map && at.phase === 'end' && <ReplaySummaryCard sum={sum} photos={photoCount} />}
        {recorder && (
          <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-danger px-2 py-0.5 text-micro font-semibold text-white">
            {t('routeReplay.recording')}
          </span>
        )}
      </div>
      {/* 지도 출처 — 지도 위 대신 아래에 (2026-12-23 사용자 요청) */}
      <p className="-mt-2 text-right text-micro text-fg-muted">
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>
        {' © '}
        <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
          OpenMapTiles
        </a>
        {' © '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
      </p>
      {/* 머무는 장소의 사진 — 지도 아래 (2026-12-27 사용자 요청) */}
      {map && photoCount > 0 && (
        <ReplayPhotoStrip
          key={at.phase === 'stay' && cur ? cur.id : ''}
          title={cur?.title ?? ''}
          photos={at.phase === 'stay' && cur ? (photos.get(cur.id) ?? []) : []}
          onOpen={
            cur && entries.get(cur.id)?.length
              ? (i) => {
                  setViewer({ item: cur.id, i, resume: playing });
                  setPlaying(false);
                }
              : undefined
          }
        />
      )}
      {createPortal(
        <span
          className="grid size-8 place-items-center rounded-full border-2 bg-surface shadow-md"
          style={{ borderColor: colorOf(curDay) }}
        >
          <Icon aria-hidden="true" className="size-4" style={{ color: colorOf(curDay) }} />
        </span>,
        dotEl,
      )}
      <ReplayControls
        playing={playing}
        speed={speed}
        days={shares}
        fillRef={fillRef}
        onToggle={() => {
          autoPaused.current = false;
          if (!playing && tRef.current >= total) seek(0);
          setPlaying((p) => !p);
        }}
        onSpeed={() => setSpeed(nextSpeed)}
        onDay={(day) => {
          const t0 = dayStartAt(day);
          if (t0 !== undefined) seek(t0);
        }}
        onStep={stepDay}
      />
      {viewer && (
        <Suspense fallback={null}>
          <PhotoViewer
            entries={entries.get(viewer.item) ?? []}
            index={viewer.i}
            onIndex={(i) => setViewer((v) => v && { ...v, i })}
            onClose={() => {
              if (viewer.resume) setPlaying(true);
              setViewer(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
